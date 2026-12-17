CREATE TYPE "public"."content_kind" AS ENUM('press_release', 'letter', 'script', 'staff_message', 'guidance', 'document');--> statement-breakpoint
CREATE TYPE "public"."due_unit" AS ENUM('minutes', 'hours', 'days');--> statement-breakpoint
CREATE TYPE "public"."notification_recipient" AS ENUM('owner', 'coordinator', 'role', 'everyone');--> statement-breakpoint
CREATE TYPE "public"."notification_trigger" AS ENUM('ready', 'due_soon', 'done', 'overdue');--> statement-breakpoint
CREATE TYPE "public"."template_version_status" AS ENUM('draft', 'published', 'retired');--> statement-breakpoint
CREATE TABLE "content_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "content_kind" NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"file_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"position" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_types_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "recovery_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid,
	"name" text NOT NULL,
	"description" text,
	"position" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recovery_roles_organization_id_name_unique" UNIQUE NULLS NOT DISTINCT("organization_id","name")
);
--> statement-breakpoint
CREATE TABLE "template_content_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"content_item_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_content_links_task_item_unique" UNIQUE("task_id","content_item_id")
);
--> statement-breakpoint
CREATE TABLE "template_dependencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_version_id" uuid NOT NULL,
	"waiting_task_id" uuid NOT NULL,
	"required_task_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_dependencies_pair_unique" UNIQUE("waiting_task_id","required_task_id"),
	CONSTRAINT "template_dependencies_not_self" CHECK ("template_dependencies"."waiting_task_id" <> "template_dependencies"."required_task_id")
);
--> statement-breakpoint
CREATE TABLE "template_notification_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"trigger" "notification_trigger" NOT NULL,
	"recipient" "notification_recipient" NOT NULL,
	"recipient_role_id" uuid,
	"delay_minutes" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_notification_rules_role_only_for_role" CHECK (("template_notification_rules"."recipient" = 'role') = ("template_notification_rules"."recipient_role_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "template_phases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_version_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phase_id" uuid NOT NULL,
	"parent_task_id" uuid,
	"lineage_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"guidance" text,
	"owner_role_id" uuid,
	"due_offset_minutes" integer,
	"due_unit" "due_unit",
	"is_required" boolean DEFAULT true NOT NULL,
	"position" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_tasks_due_offset_not_negative" CHECK ("template_tasks"."due_offset_minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "template_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" uuid NOT NULL,
	"status" "template_version_status" DEFAULT 'draft' NOT NULL,
	"version_number" integer,
	"change_note" text,
	"published_at" timestamp with time zone,
	"published_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_versions_template_id_version_number_unique" UNIQUE("template_id","version_number")
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type_id" uuid,
	"name" text NOT NULL,
	"summary" text,
	"when_to_use" text,
	"created_by" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_template_author" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "recovery_roles" ADD CONSTRAINT "recovery_roles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_content_links" ADD CONSTRAINT "template_content_links_content_item_id_content_items_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."content_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_content_links" ADD CONSTRAINT "template_content_links_task_id_template_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."template_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_dependencies" ADD CONSTRAINT "template_dependencies_template_version_id_template_versions_id_fk" FOREIGN KEY ("template_version_id") REFERENCES "public"."template_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_dependencies" ADD CONSTRAINT "template_dependencies_waiting_task_id_template_tasks_id_fk" FOREIGN KEY ("waiting_task_id") REFERENCES "public"."template_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_dependencies" ADD CONSTRAINT "template_dependencies_required_task_id_template_tasks_id_fk" FOREIGN KEY ("required_task_id") REFERENCES "public"."template_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_notification_rules" ADD CONSTRAINT "template_notification_rules_task_id_template_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."template_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_notification_rules" ADD CONSTRAINT "template_notification_rules_recipient_role_id_recovery_roles_id_fk" FOREIGN KEY ("recipient_role_id") REFERENCES "public"."recovery_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_phases" ADD CONSTRAINT "template_phases_template_version_id_template_versions_id_fk" FOREIGN KEY ("template_version_id") REFERENCES "public"."template_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_tasks" ADD CONSTRAINT "template_tasks_phase_id_template_phases_id_fk" FOREIGN KEY ("phase_id") REFERENCES "public"."template_phases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_tasks" ADD CONSTRAINT "template_tasks_parent_task_id_template_tasks_id_fk" FOREIGN KEY ("parent_task_id") REFERENCES "public"."template_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_tasks" ADD CONSTRAINT "template_tasks_owner_role_id_recovery_roles_id_fk" FOREIGN KEY ("owner_role_id") REFERENCES "public"."recovery_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_versions" ADD CONSTRAINT "template_versions_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_versions" ADD CONSTRAINT "template_versions_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_event_type_id_event_types_id_fk" FOREIGN KEY ("event_type_id") REFERENCES "public"."event_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "template_dependencies_required_task_id_index" ON "template_dependencies" USING btree ("required_task_id");--> statement-breakpoint
CREATE INDEX "template_notification_rules_task_id_index" ON "template_notification_rules" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "template_phases_template_version_id_position_index" ON "template_phases" USING btree ("template_version_id","position");--> statement-breakpoint
CREATE INDEX "template_tasks_phase_id_position_index" ON "template_tasks" USING btree ("phase_id","position");--> statement-breakpoint
CREATE INDEX "template_tasks_parent_task_id_index" ON "template_tasks" USING btree ("parent_task_id");--> statement-breakpoint
CREATE UNIQUE INDEX "template_versions_one_draft" ON "template_versions" USING btree ("template_id") WHERE "template_versions"."status" = 'draft';--> statement-breakpoint
CREATE INDEX "templates_event_type_id_index" ON "templates" USING btree ("event_type_id");