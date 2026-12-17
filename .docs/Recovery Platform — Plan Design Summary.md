# Recovery Platform — Plan Design Summary

Dec 16, 2026 · Sergey Dub

A template is built from a small set of blocks: it holds phases, a phase holds tasks, and each task carries an owner, a due time and sub-tasks. A site copies a template to get its own plan, and runs that plan as an exercise or a real recovery.

The words follow version 2 of the terminology, dated 12 December 2026.

## The design in one picture

A template holds phases, a phase holds tasks, and a site copies it as its plan. Boxes inside boxes show what holds what. Arrows show what a block uses or becomes.

```mermaid
flowchart TB
  subgraph Template["Template: in numbered versions"]
    subgraph Phase["Phase: a stretch of time, such as First hour or First day"]
      subgraph Task["Task: one action, one owner, one due time"]
        Sub["Sub-task: a task inside a task, one level deep"]
        Dep["Dependencies: what must be done first"]
      end
    end
  end
  Template -.-> Type["Type of event: optional grouping"]
  Task --> Role["Recovery role: who owns the task"]
  Task --> Notif["Notifications: who is told, and when"]
  Task --> Lib["Library content: sample wording"]
  Template -- a site copies it --> Plan["Plan: the site's own adapted copy"]
  Dir["Directory: the site's contacts"] -- fills the roles --> Plan
  Plan -- is run as --> Run["Exercise or recovery: the plan being run"]
```

The task is the center of the design. Everything above it groups tasks, and everything beside it says who does a task, what must come first, who is told, and what wording to use.

## The blocks

| Block | What it is | Who makes it |
| --- | --- | --- |
| Type of event | What happened, such as a violent death on campus or a missing student. Types group templates; a template can go without one. | Provider |
| Template | The expert’s general plan for one type of event, which sites copy | Provider |
| Phase | A stretch of time that groups tasks, such as First hour | Provider, adjusted by the site |
| Task | One action with one owner and one due time | Provider, adjusted by the site |
| Sub-task | A task inside a task. It can have everything a task has, except sub-tasks of its own. | Provider, adjusted by the site |
| Dependency | A rule that one task or sub-task waits for another | Provider, adjusted by the site |
| Recovery role | The part someone plays, such as Press liaison | Provider; a site can add its own |
| Notifications | Who is told when a task is ready, done or late | Provider |
| Library content | Sample wording and guidance attached to a task | Provider, for all host organizations |
| Directory | The site’s people and outside services | Site |
| Plan | The site’s own copy of a template, with its people in the roles | Site |
| Exercise or recovery | One run of a site’s plan, as a drill or for a real event | Site |

## How the blocks relate

### Inside a template

- A template can be given one type of event, which groups it with others. The type is optional, and a type can have more than one template. Types are a flat list with no built-in entries.
- A template holds phases, in order. A phase holds tasks, in order.
- A task is owned by one recovery role. A role can own many tasks.
- A task can hold sub-tasks, one level deep. A sub-task takes its parent’s owner and due time unless given its own.
- A task or sub-task can wait for another, including one owned by a different role.
- A task or sub-task carries its notifications and links to library content.
- A due time is an offset from the start, such as 2 hours or Day 3.
- There are no checklists in the first release. Sub-tasks do that job.

### From template to site

- A site copies a template to get its plan. The copy has the same blocks: phases, tasks, sub-tasks and dependencies.
- Templates and plans are stored apart. Every host organization can see the templates; only one can see a plan.
- The site’s directory fills the roles. Each recovery role is assigned a contact, with a backup. One contact can hold several roles.
- The site adjusts its copy. The template does not change.
- A template is published in versions. A plan remembers which version it came from, so a newer version can be offered to the site.
- A template author works for the provider and belongs to no host organization.

### From plan to run

- A site runs a plan as an exercise or as a real recovery.
- A run is a snapshot of the plan at the moment it starts. Later edits to the plan do not change a run in progress.
- At the start, every offset becomes an absolute date and time. The coordinator can move it afterwards.
- During a run, each task and sub-task has a status, and the activity log records every change.

## Where the detail lives

| For | See |
| --- | --- |
| Tables, columns, rules, forms and publishing | [Template: Tables and Forms](Recovery%20Platform%20—%20Template%20Tables%20and%20Forms.md) |
| Requirements, roles, screens and delivery phases | [Product Specification](Recovery%20Platform%20—%20Product%20Specification.md) |
| The meaning of each term | [Terminology](Recovery%20Platform%20—%20Terminology.md) |
| What the screens look like | Screen mocks. Not yet reviewed, and not kept in this folder. |
