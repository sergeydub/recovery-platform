-- Rules for the template tables that Drizzle's schema can't express.
-- Design: .docs/Recovery Platform — Template Tables and Forms.md,
-- "Constraints the database enforces".

-- Order is stable. Deferred, so a reorder can swap positions in one transaction.
ALTER TABLE "template_phases" ADD CONSTRAINT "template_phases_position_unique"
	UNIQUE ("template_version_id", "position") DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "template_tasks" ADD CONSTRAINT "template_tasks_position_unique"
	UNIQUE NULLS NOT DISTINCT ("phase_id", "parent_task_id", "position") DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "template_content_links" ADD CONSTRAINT "template_content_links_position_unique"
	UNIQUE ("task_id", "position") DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint

-- A sub-task's parent is a task, not another sub-task, and is in the same phase.
CREATE FUNCTION template_tasks_check_parent() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	parent template_tasks%ROWTYPE;
BEGIN
	IF NEW.parent_task_id IS NULL THEN
		RETURN NEW;
	END IF;
	SELECT * INTO parent FROM template_tasks WHERE id = NEW.parent_task_id;
	IF parent.parent_task_id IS NOT NULL THEN
		RAISE EXCEPTION 'A sub-task cannot have sub-tasks'
			USING ERRCODE = 'check_violation';
	END IF;
	IF parent.phase_id <> NEW.phase_id THEN
		RAISE EXCEPTION 'A sub-task must be in the same phase as its task'
			USING ERRCODE = 'check_violation';
	END IF;
	IF EXISTS (SELECT 1 FROM template_tasks WHERE parent_task_id = NEW.id) THEN
		RAISE EXCEPTION 'A task with sub-tasks cannot become a sub-task'
			USING ERRCODE = 'check_violation';
	END IF;
	RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER template_tasks_check_parent BEFORE INSERT OR UPDATE OF parent_task_id, phase_id ON "template_tasks"
	FOR EACH ROW EXECUTE FUNCTION template_tasks_check_parent();--> statement-breakpoint

-- Moving a task to another phase takes its sub-tasks with it.
CREATE FUNCTION template_tasks_move_sub_tasks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	UPDATE template_tasks SET phase_id = NEW.phase_id WHERE parent_task_id = NEW.id;
	RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER template_tasks_move_sub_tasks AFTER UPDATE OF phase_id ON "template_tasks"
	FOR EACH ROW WHEN (NEW.parent_task_id IS NULL AND OLD.phase_id IS DISTINCT FROM NEW.phase_id)
	EXECUTE FUNCTION template_tasks_move_sub_tasks();--> statement-breakpoint

-- Nothing in a published version changes. Each function below finds the status
-- of the version a row belongs to. No status means the version is being
-- deleted and this row is going with it (a discarded draft), which is allowed.
CREATE FUNCTION template_phase_version_status(phase uuid) RETURNS template_version_status
LANGUAGE sql STABLE AS $$
	SELECT v.status FROM template_phases p
	JOIN template_versions v ON v.id = p.template_version_id
	WHERE p.id = phase;
$$;--> statement-breakpoint
CREATE FUNCTION template_task_version_status(task uuid) RETURNS template_version_status
LANGUAGE sql STABLE AS $$
	SELECT template_phase_version_status(t.phase_id) FROM template_tasks t WHERE t.id = task;
$$;--> statement-breakpoint
CREATE FUNCTION template_reject_unless_draft(status template_version_status) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
	IF status IS NOT NULL AND status <> 'draft' THEN
		RAISE EXCEPTION 'A % template version cannot be changed', status
			USING ERRCODE = 'restrict_violation';
	END IF;
END;
$$;--> statement-breakpoint

CREATE FUNCTION template_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP = 'DELETE' THEN
		-- Deleting a whole template is refused too, once it has been published.
		PERFORM template_reject_unless_draft(OLD.status);
		RETURN OLD;
	END IF;
	IF OLD.status = 'draft' THEN
		RETURN NEW;
	END IF;
	-- The only change allowed after publishing: a published version is retired.
	IF OLD.status = 'published' AND NEW.status = 'retired'
		AND (to_jsonb(NEW) - 'status') = (to_jsonb(OLD) - 'status') THEN
		RETURN NEW;
	END IF;
	PERFORM template_reject_unless_draft(OLD.status);
	RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER template_versions_guard BEFORE UPDATE OR DELETE ON "template_versions"
	FOR EACH ROW EXECUTE FUNCTION template_versions_guard();--> statement-breakpoint

CREATE FUNCTION template_phases_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	status template_version_status;
BEGIN
	IF TG_OP <> 'INSERT' THEN
		SELECT v.status INTO status FROM template_versions v WHERE v.id = OLD.template_version_id;
		PERFORM template_reject_unless_draft(status);
	END IF;
	IF TG_OP <> 'DELETE' THEN
		SELECT v.status INTO status FROM template_versions v WHERE v.id = NEW.template_version_id;
		PERFORM template_reject_unless_draft(status);
		RETURN NEW;
	END IF;
	RETURN OLD;
END;
$$;--> statement-breakpoint
CREATE TRIGGER template_phases_guard BEFORE INSERT OR UPDATE OR DELETE ON "template_phases"
	FOR EACH ROW EXECUTE FUNCTION template_phases_guard();--> statement-breakpoint

CREATE FUNCTION template_tasks_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP <> 'INSERT' THEN
		PERFORM template_reject_unless_draft(template_phase_version_status(OLD.phase_id));
	END IF;
	IF TG_OP <> 'DELETE' THEN
		PERFORM template_reject_unless_draft(template_phase_version_status(NEW.phase_id));
		RETURN NEW;
	END IF;
	RETURN OLD;
END;
$$;--> statement-breakpoint
CREATE TRIGGER template_tasks_guard BEFORE INSERT OR UPDATE OR DELETE ON "template_tasks"
	FOR EACH ROW EXECUTE FUNCTION template_tasks_guard();--> statement-breakpoint

CREATE FUNCTION template_dependencies_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	status template_version_status;
BEGIN
	IF TG_OP <> 'INSERT' THEN
		SELECT v.status INTO status FROM template_versions v WHERE v.id = OLD.template_version_id;
		PERFORM template_reject_unless_draft(status);
	END IF;
	IF TG_OP <> 'DELETE' THEN
		SELECT v.status INTO status FROM template_versions v WHERE v.id = NEW.template_version_id;
		PERFORM template_reject_unless_draft(status);
		RETURN NEW;
	END IF;
	RETURN OLD;
END;
$$;--> statement-breakpoint
CREATE TRIGGER template_dependencies_guard BEFORE INSERT OR UPDATE OR DELETE ON "template_dependencies"
	FOR EACH ROW EXECUTE FUNCTION template_dependencies_guard();--> statement-breakpoint

-- Shared by the tables that hang off a task through a task_id column.
CREATE FUNCTION template_task_children_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP <> 'INSERT' THEN
		PERFORM template_reject_unless_draft(template_task_version_status(OLD.task_id));
	END IF;
	IF TG_OP <> 'DELETE' THEN
		PERFORM template_reject_unless_draft(template_task_version_status(NEW.task_id));
		RETURN NEW;
	END IF;
	RETURN OLD;
END;
$$;--> statement-breakpoint
CREATE TRIGGER template_notification_rules_guard BEFORE INSERT OR UPDATE OR DELETE ON "template_notification_rules"
	FOR EACH ROW EXECUTE FUNCTION template_task_children_guard();--> statement-breakpoint
CREATE TRIGGER template_content_links_guard BEFORE INSERT OR UPDATE OR DELETE ON "template_content_links"
	FOR EACH ROW EXECUTE FUNCTION template_task_children_guard();
