# Recovery Platform — Product Specification

Dec 5, 2026 · Sergey Dub

## Summary

Recovery Platform is a multi-tenant web service that lets an organization prepare, rehearse and run the recovery that follows an emergency at any of its sites. It starts where emergency response ends: the moment the threat is over and the site has to deal with hospitals, families, press, cleanup and reopening.

School districts and their schools are the first customers, and the examples here come from them. The product itself uses two neutral terms, **organization** and **site**, and each organization can rename both for its own users.

The core of the product is the **plan**: a timed sequence of tasks for one type of event, each task owned by a named person. The provider writes a general plan as a template, and a site copies a template to get its own plan. Starting a plan notifies everyone involved, tracks who has done what, and tells the recovery coordinator when someone falls behind.

A template becomes a site's plan, and a plan becomes a run.

```mermaid
flowchart LR
  Template["Template: written by the provider for one type of event, published in versions"]
  Plan["Plan: the site's own copy, adapted to its people and resources"]
  Run["Exercise or recovery: one run of the plan, with absolute due times"]
  Template -- a site copies it --> Plan
  Plan -- is started as --> Run
```

The provider writes each template once. Every site keeps its own adapted copy, and each exercise or recovery runs from a snapshot of that copy.

This specification is drawn from the working session of 5 December 2026 between Sergey Dub and Craig Compiano. Items marked *Assumption* were not stated in the meeting and are proposals to confirm.

### What the meeting settled

| Topic | Decision |
| --- | --- |
| Tenancy | Many organizations share one platform. Each organization's data is isolated. |
| Hierarchy | The contracted top-level organization, a school district in the meeting's example, has sites under it: its schools. Each site has a responsible administrator. |
| Members and contacts | Members log in. Contacts are documented people and services (police, hospital, press, PTA, custodian, teachers) who may never log in. A contact's role decides whether they also need access. |
| Recovery coordinator | The person at each site who maintains and runs the site’s plans. |
| Plans | Supplied as templates per type of event. Each site adapts them to its staff and resources. |
| Sub-playbooks | Each major step in the master playbook has a checklist for the person who owns it. Steps in different checklists can depend on each other. |
| Three modes | Preparation, periodic exercise, and live recovery. |
| Notifications | Starting a plan notifies stakeholders. Finishing a task can notify or unlock another. Overdue tasks go to the coordinator. |
| Simplicity | More guided and more rigid than Jira. A comprehensive baseline that sites trim and adjust. Deeper customization is a later, possibly paid, service. |
| Content library | Curated sample emails, press releases and guidance that steps can link to. |
| Logging | Preparation, exercises and live runs are all logged: who, what, when. |
| Billing | Automated monthly or annual subscription. No manual invoices. |
| First build | An authoring interface so Cheri, the subject-matter expert, can create templates herself. |

### Starting point

The prototype already has sign-in (Clerk, with Google SSO), organizations with invitations and roles, an app shell with dashboard and settings, and a Postgres schema with organizations, users, memberships, incidents and an audit log. It has no recovery functionality yet.

## Goals and scope

The near-term goal is a working product Cheri can talk about, and possibly demonstrate, at the national conference of school administrators in February 2027.

### Goals

1. **Let an expert author templates without a developer.** Cheri builds and edits templates, tasks and linked content in the product. This comes first because it tests whether the model captures real recovery work.
2. **Make a site ready before anything happens.** A coordinator with no training can load contacts, adapt a plan and assign every task, guided by an implementation guide.
3. **Run a recovery from one place.** One action starts the plan, notifies everyone, and shows the coordinator where every task stands.
4. **Guide communication.** The product tells administrators what to say, to whom and when, with ready-made wording. Early, clear communication with families is the outcome Cheri's experience points to.
5. **Leave a record.** Every action in preparation, exercise and live recovery is logged so an organization can show what it did.
6. **Scale as a subscription.** Organizations sign up, pay and manage their own account without manual work from the provider.
7. **Fit more than schools.** The product's own vocabulary is neutral, and each organization sets the words its users see. School-specific language lives in templates and content, not in the product.

### Out of scope for the first release

- Emergency response itself: lockdown, alarms, calling 911. The platform starts after the immediate threat is over.
- A free-form workflow designer in the style of Jira. Sites adjust a baseline; they do not design state machines.
- Mass notification to everyone an event affects, such as all parents and students. The platform notifies the people named in the plan. Wider communication is drafted here and sent through the organization's existing channels. *Assumption.*
- Native mobile apps. The web app works on a phone.

### Success measures

| Measure | Target |
| --- | --- |
| Cheri authors a complete template for one type of event, unaided | Before the February 2027 conference |
| A new site goes from sign-up to a fully assigned plan | Under 2 hours of coordinator time. *Assumption.* |
| Everyone in a started plan is notified | Within 1 minute of start. *Assumption.* |
| Tasks with a named, reachable owner at exercise time | 100% |

## Users, roles and permissions

The platform separates two things the meeting kept distinct: **who can log in** (members) and **who has a part in recovery** (contacts). A person can be both.

### Organization hierarchy

- **Provider.** The company that operates the platform. Its staff maintain the template and content libraries.
- **Host organization.** The subscribing customer and the tenant boundary, called organization for short in this document. An organization sees only its own data. For the first customers this is a school district.
- **Site.** A place the organization is responsible for: a school, a campus, a branch, a plant. Plans, contacts and recoveries belong to a site. Organization-wide contacts, such as a superintendent or a central press officer, are shared with every site.

### Terminology per organization

"Organization", "site" and "plan" are the product's default words, and the words used in code, data and this specification. Each organization can replace them with its own, and a site can choose its own word for plan. Requirements ORG-7 to ORG-12 and TPL-11 cover this. Version 2 of the terminology leaves open which words are renameable in the first release.

The glossary of every product term, the rules for changing words, and the record of naming decisions are in [Recovery Platform — Terminology](Recovery%20Platform%20—%20Terminology.md).

### Access roles

| Role | Scope | Can do |
| --- | --- | --- |
| Template author | Provider | Create and publish templates and library content for all organizations. Cheri's role. |
| Account owner | Organization | Everything an organization administrator can do. In addition: manage the subscription and payment method, appoint and remove organization administrators, share or transfer ownership, export all the organization's data, and close or delete the organization. |
| Organization administrator | Organization | Manage sites, members, terminology and organization-wide contacts. See every site's readiness, exercises and recoveries. Assign recovery coordinators. See billing, but not change it. |
| Recovery coordinator | One site, or several | Maintain the site's contacts and plans. Start and run exercises and recoveries. Reassign tasks. Receive overdue alerts. |
| Recovery participant | Tasks assigned to them | See the running plan’s status. Work their own tasks and sub-tasks. Update their own contact details. Cannot change how the recovery runs. |
| Contact | None | No login. Receives notifications. Appears as the owner of tasks that a coordinator marks complete on their behalf. |

The account owner holds the organization's account; the organization administrator runs it day to day. The person who signs up is the first account owner. There is always at least one, and ownership can be shared or transferred. An owner is also an organization administrator, so an organization run by one person deals with a single role. The owner role adds no visibility: organization administrators already see every site.

A coordinator turns a contact into a recovery participant by inviting them. The contact record stays the same; it gains a login.

*Assumption:* a contact without a login can still open their own tasks through a personal, expiring link in the notification. This avoids forcing a fire chief or a cleanup contractor to create an account during an emergency. See open questions.

### Recovery roles

A recovery role is the part someone plays in a plan, separate from their access role. Templates name roles, not people. The school templates use Press liaison, Family liaison, Hospital liaison, Law enforcement contact, Facilities lead, Counseling lead and Principal. Each site assigns its own contacts to those roles once, and every plan picks the assignment up. One contact can hold several roles.

This is how a rural school handles a missing press department: the Press liaison role is mapped to a named staff member instead of an office.

### Protected contact data

Phone numbers, email addresses and physical addresses are sensitive. They are visible only to organization administrators and to coordinators of the contact's site. Participants see names and roles of others in a running plan, and contact details only where a task requires them to reach that person. Every view and export of contact details is logged.

## Functional requirements

Requirements are numbered by module so they can be referred to in review. "Must" is first release; "Later" is deferred.

### 1. Organizations and sites

| # | Requirement | Priority |
| --- | --- | --- |
| ORG-1 | A person signs up, creates an organization and becomes its account owner, who is also an organization administrator. | Must (exists) |
| ORG-2 | An organization administrator adds, renames and archives sites. Each site has a name, address, time zone and at least one recovery coordinator. | Must |
| ORG-3 | Members are invited by email and given an access role and, for coordinators, one or more sites. | Must (invites exist; site scope is new) |
| ORG-4 | A member who belongs to several organizations switches between them. | Must (exists) |
| ORG-5 | An organization dashboard shows each site's readiness, last exercise and any recovery in progress. | Must |
| ORG-6 | Archiving a site keeps its history readable and stops billing for it. | Must |
| ORG-7 | An organization administrator sets the organization's own words for "organization", "site" and "plan". Site and plan each have a singular and a plural. Defaults are Organization, Site, Sites, Plan and Plans. | Must |
| ORG-8 | The chosen words replace the defaults everywhere that organization's users look: navigation, headings, buttons, the administrator role name, notifications, reports and exports. | Must |
| ORG-9 | Choosing a sector at sign-up pre-fills the words. K-12 education sets District, School and Schools. | Must |
| ORG-10 | Changing the words takes effect at once and changes no stored record. The change itself is logged. | Must |
| ORG-11 | An organization renames other terms, such as recovery coordinator or participant. | Later |
| ORG-12 | A recovery coordinator sets a different word for "plan" for their own site. Screens, reports and notifications about that site use the site's word. Screens that span sites use the organization's word. A site with no word of its own uses the organization's. | Must |
| ORG-13 | An organization always has at least one account owner. An owner can make another member an owner, or transfer ownership and step down. The last owner cannot leave or be removed. | Must |
| ORG-14 | Only an account owner appoints and removes organization administrators, exports all the organization's data, and closes or deletes the organization. Each of these asks for confirmation and is logged. | Must |

### 2. Directory

The directory is a site's inventory of everyone with a part in recovery. Each entry is a contact, of one of two kinds: a **person** or a **service**, such as a police department, a hospital or a cleanup company.

| # | Requirement | Priority |
| --- | --- | --- |
| CON-1 | A coordinator adds a contact to the directory as a person or as a service. A service can have one or more people under it. | Must |
| CON-2 | A contact holds name, title, affiliation (the body they belong to, such as a police department), mobile and office phone, email, physical address, preferred channel, and notes. | Must |
| CON-3 | Contacts are imported from a CSV file, with a preview that flags duplicates and missing phone or email. | Must |
| CON-4 | A contact is assigned one or more recovery roles. A role can have a primary and a backup contact. | Must |
| CON-5 | A contact is scoped to one site or shared organization-wide. | Must |
| CON-6 | A contact can be invited to become a recovery participant with a login. | Must |
| CON-7 | Each contact shows when its details were last confirmed. Contacts not confirmed in 12 months are flagged. *Assumption on the period.* | Must |
| CON-8 | The platform sends a contact a confirmation request; the contact confirms or corrects their own details from the message. | Later |

### 3. Template library

The provider's catalogue of templates, organized by type of event. This is the authoring interface the meeting set as the first thing to build.

| # | Requirement | Priority |
| --- | --- | --- |
| TPL-1 | A template author creates a template with a name, optional type of event, sector, description and guidance for when to use it. | Must |
| TPL-2 | Types of event are a managed list. Initial set, for schools: school shooting, death of a student or staff member, suicide, natural disaster. | Must |
| TPL-3 | A template is a list of tasks grouped into phases, for example First hour, First day, Days 2 to 3, First week, Reopening. | Must |
| TPL-4 | Each task has a title, guidance text, the recovery role that owns it, a time it is due as an offset from the start, a required or optional flag, and who is notified. | Must |
| TPL-5 | A task can have sub-tasks, one level deep. A sub-task can have everything a task has except sub-tasks of its own. With no owner or due time of its own, it takes its parent’s. There are no checklists in the first release. | Must |
| TPL-6 | A task or sub-task can depend on another, including one with a different owner. | Must |
| TPL-7 | Tasks and sub-tasks link to library content such as a sample press release. | Must |
| TPL-8 | Tasks and sub-tasks are reordered by dragging, duplicated and deleted. | Must |
| TPL-9 | A template is a draft until published. Publishing creates a numbered version. Organizations are told when a template they adopted has a newer version. | Must |
| TPL-10 | The author previews a template as a coordinator would see it, and can run it as a simulated recovery. | Must |
| TPL-11 | Template text refers to the organization and the site through placeholders, which show each organization's own words. | Must |
| TPL-12 | A template can be offered as a paid add-on. | Later |
| TPL-13 | Organizations create their own templates from scratch. | Later |

### 4. Site plans

A plan is the site's own copy of a template, adapted to its people and resources.

| # | Requirement | Priority |
| --- | --- | --- |
| PBK-1 | A coordinator adopts a published template. The site gets an editable copy; the template is untouched. | Must |
| PBK-2 | Recovery roles are resolved to the site's contacts automatically. Tasks whose role has no contact are flagged. | Must |
| PBK-3 | The coordinator can reassign a task to a specific contact, change its due time, edit its guidance, and add sub-tasks. | Must |
| PBK-4 | The coordinator can remove optional tasks and add tasks of their own. Required tasks cannot be removed, only reassigned. | Must |
| PBK-5 | Every difference from the template is marked, with a way to revert it. | Must |
| PBK-6 | A plan is Ready when every task has a reachable owner. Only a Ready plan can be started live; any plan can be exercised. | Must |
| PBK-7 | An organization administrator can adopt and adapt a plan once and push it to all sites as their starting copy. | Later |
| PBK-8 | When the template has a new version, the coordinator reviews the differences and accepts them task by task. | Later |

### 5. Preparation

| # | Requirement | Priority |
| --- | --- | --- |
| PRE-1 | Each site has an implementation guide: site details, coordinator and backup, contacts, role assignment, plans adopted, plans ready, first exercise. | Must |
| PRE-2 | A readiness score per site combines the implementation guide, stale contacts and time since the last exercise. | Must |
| PRE-3 | The coordinator is reminded when contacts go stale, a role loses its contact, or an exercise is due. | Must |

### 6. Exercises and live recovery

An exercise and a live recovery are the same engine. An exercise is labelled as a drill in every screen and message, and can run with time compressed.

| # | Requirement | Priority |
| --- | --- | --- |
| RUN-1 | A coordinator or organization administrator starts a recovery: choose the site, the type of event, the plan, and exercise or live. | Must |
| RUN-2 | Before starting, the platform shows who will be notified and how, and asks for an explicit confirmation. | Must |
| RUN-3 | On start the clock begins, every task and sub-task gets an absolute due date and time calculated from its offset, and all owners are notified. | Must |
| RUN-4 | The coordinator's view shows every task on a timeline with its owner, status and time remaining. Statuses: Waiting, Ready, In progress, Done, Overdue, Skipped. | Must |
| RUN-5 | A task is Waiting until the tasks it depends on are done. When they are, it becomes Ready and its owner is notified. | Must |
| RUN-6 | An owner sees only their own tasks and sub-tasks, in order, with guidance and linked content, and marks each one done. | Must |
| RUN-7 | When a task is overdue the owner is reminded and the coordinator is notified. | Must |
| RUN-8 | The coordinator can complete a task on someone's behalf, reassign it, move its due time, skip it with a reason, or add a task. Each is logged. | Must |
| RUN-9 | Participants and the coordinator can add a note or attach a file to any task. | Must |
| RUN-10 | All participants see a shared status page: the current phase, what is done, what is next, and coordinator announcements. | Must |
| RUN-11 | The coordinator closes the recovery. A summary report shows the timeline, each task’s owner and completion time, notes, and messages sent. | Must |
| RUN-12 | An exercise ends with a list of findings: unreachable contacts, unassigned tasks, tasks that ran late. | Must |
| RUN-13 | A site can have more than one recovery in progress. | Later |
| RUN-14 | Organization-level recoveries that span several sites. | Later |

### 7. Notifications

| # | Requirement | Priority |
| --- | --- | --- |
| NOT-1 | Notifications go by email and by text message, using each contact's preferred channel, with the other as fallback. | Must |
| NOT-2 | Events that notify: recovery started, task ready, task due soon, task overdue, task reassigned, announcement, recovery closed. | Must |
| NOT-3 | Each message names the site, says whether it is a drill, states what the person must do, and links to their tasks. | Must |
| NOT-4 | Delivery status is recorded per message. Failed deliveries are shown to the coordinator at once. | Must |
| NOT-5 | A recipient acknowledges receipt from the message. Unacknowledged start notices are flagged to the coordinator after 10 minutes. *Assumption on the period.* | Must |
| NOT-6 | Automated voice calls. | Later |

### 8. Content library

| # | Requirement | Priority |
| --- | --- | --- |
| LIB-1 | The provider publishes curated content: sample emails, press releases, letters to families, talking points, guidance articles. | Must |
| LIB-2 | Content is categorized by kind, audience, sector and type of event, and is searchable. | Must |
| LIB-3 | Content is linked to template tasks and sub-tasks and opens in place during a recovery. | Must |
| LIB-4 | Sample wording has placeholders, such as site name and date, that are filled in when the content is opened in a recovery. | Must |
| LIB-5 | An organization saves its own adapted copy of any item and uploads its own documents. | Must |
| LIB-6 | A message drafted from a sample is copied or downloaded for sending through the organization's own channels. | Must |

### 9. Activity log

| # | Requirement | Priority |
| --- | --- | --- |
| LOG-1 | Every change is recorded: who, what, when, and before and after values. This covers contacts, plans, recoveries, notifications, access and settings. | Must |
| LOG-2 | Entries cannot be edited or deleted by any organization user. | Must |
| LOG-3 | The log is filtered by site, person, recovery, kind of action and date, and exported to CSV and PDF. | Must |
| LOG-4 | Each recovery has its own timeline view of the log. | Must |
| LOG-5 | Retention period and legal-hold behaviour. | Open question |

### 10. Subscription and billing

| # | Requirement | Priority |
| --- | --- | --- |
| BIL-1 | An organization subscribes by card, monthly or annually, without contacting the provider. | Must |
| BIL-2 | The price is computed from a metered quantity. *Assumption: a per-site fee, with a base fee per organization.* The quantity updates automatically as sites are added or archived. | Must |
| BIL-3 | Account owners choose the plan and manage the payment method. Owners and organization administrators see the plan, the next charge and past receipts. | Must |
| BIL-4 | New organizations get a free trial. *Assumption: 30 days.* | Must |
| BIL-5 | Failed payment moves the organization through Past due, Suspended and Deleted. *Assumption: 14 days of retries, then 60 days suspended and read-only, then deletion after a final warning.* | Must |
| BIL-6 | A recovery in progress is never interrupted by a billing state. | Must |
| BIL-7 | A suspended organization is restored in full by paying. | Must |
| BIL-8 | Receipts, failed-payment warnings and suspension notices go to every account owner. | Must |

## Screens and navigation

Eight screens are mocked. The mocks have not been reviewed yet and are not kept in this folder. They share one made-up organization and one exercise so they read as a single story. Tasks and sample wording in the mocks are stand-ins for Cheri's content.

The organization in the mocks is a school district that has set its words to District, School and Schools. Its screens therefore say "Schools" where an organization on the defaults would see "Sites".

### Navigation

Organization users see: Dashboard, Recoveries, My tasks, Plans, Directory, Library, Sites, Activity log, Settings. The Sites entry shows the organization's own plural, such as Schools, and the Plans entry follows the same rule. Recovery participants see only My tasks and the status of a recovery they are part of. Template authors see a provider area: Templates, Content library, Types of event, Recovery roles, Organizations.

The prototype's Incidents, Tasks and Documents pages become Recoveries, My tasks and Library.

### Mocked screens

| # | Screen | Who uses it | What it shows | Requirements |
| --- | --- | --- | --- | --- |
| 1 | Template studio | Template author | Tasks grouped by phase on the left. The selected task on the right: guidance, owner role, due time, sub-tasks, dependencies and notifications. | TPL-1 to TPL-10 |
| 2 | Organization dashboard | Organization administrator | Readiness per site, a recovery in progress, one site's implementation guide, organization-wide to-dos. | ORG-5, ORG-8, PRE-1, PRE-2 |
| 3 | Directory and recovery roles | Coordinator | The directory's people and services, with access level and last-confirmed date. Role mapping with primary and backup. | CON-1 to CON-7 |
| 4 | Content library | Coordinator, participants | Searchable list, a sample with fill-in fields, and the tasks that link to it. | LIB-1 to LIB-6 |
| 5 | Start a recovery | Coordinator | Type of event, exercise or real, and exactly who will be notified, with gaps flagged before starting. | RUN-1 to RUN-3 |
| 6 | Recovery in progress | Coordinator | Every task with status, owner, sub-task progress and due time. An attention panel for overdue tasks and unacknowledged notices. Live activity. | RUN-4 to RUN-10, NOT-4, NOT-5 |
| 7 | Participant tasks | Participant, on a phone | One task, its guidance and its sub-tasks, with linked samples. Sub-tasks tick off. | RUN-6, RUN-9 |
| 8 | Activity log | Organization administrator, coordinator | Filterable, exportable record across exercises, notifications, plan edits, contact changes and access. | LOG-1 to LOG-4 |

### Not yet mocked

- Terminology settings: the words for organization, site and plan, a site's own word for plan, a sector preset, and a live preview of the navigation.
- Site plan editor. It is the template studio with two differences: changes from the template are marked, and required tasks cannot be removed.
- Sites list and site detail.
- Shared status page for all participants.
- Exercise findings and recovery summary report.
- Billing. Shown inside the existing Settings area.
- Notification messages as they arrive by text and email.

## Data model

Every table except the provider's template and library catalogue carries the organization's id and is isolated by row-level security in Postgres. The first five tables exist today; the rest are new. Table and column names use the neutral terms whatever words an organization displays.

| Entity | Purpose | Key fields |
| --- | --- | --- |
| organizations | The tenant. Mirrored from Clerk. | name, sector, terminology (its words for organization, site and plan), plan, billing state, site count |
| users | A person with a login. Mirrored from Clerk. | email, name |
| memberships | A user's access role in an organization. | role: account owner, organization admin, coordinator, participant |
| incidents | The event a recovery responds to. Exists; type list to be replaced by event types. | site, event type, title, occurred at, status |
| audit\_log | Append-only activity log. Exists; to be extended. | actor, action, entity, before, after, run, time |
| sites | A place under an organization. | name, address, time zone, its own word for plan (optional), archived at |
| site\_memberships | Which sites a coordinator covers. | user, site |
| contacts | A directory entry: a person or service with a part in recovery. | kind (person or service), name, title, affiliation, parent contact, phones, email, address, preferred channel, site or organization-wide, linked user, last confirmed |
| recovery\_roles | The parts people play. Provider-defined per sector; an organization can add its own. | name, description, sector |
| role\_assignments | Maps a role to a site's contact. | site, role, contact, primary or backup |
| event\_types | Types of event. Provider-managed. | name, description, sector |
| templates | A general plan written by the provider for sites to copy. | event type, sector, name, status |
| template\_versions | A published snapshot of a template. | version, published at, published by |
| plans | A site's copy of a template version. | site, template version, name, status: draft or ready |
| phases | A named group of tasks. | plan or template version, name, order |
| tasks | A task, or a sub-task when it has a parent task. | phase, title, guidance, owner role, owner contact override, due offset, required, order, changed from template |
| dependencies | "This waits for that" between tasks or sub-tasks. | from, to |
| notification\_rules | Who hears about a task and when. | task, event, recipients |
| runs | One execution of a plan. | incident, plan snapshot, mode: exercise or live, started by, started at, closed at |
| run\_tasks | Live state of each task and sub-task, with its absolute due time. | status, due at, owner, completed by, completed at, skip reason |
| run\_notes | Notes, files and announcements in a run. | run, task, author, body, attachment |
| notifications | Every message sent. | run, recipient, channel, event, sent, delivered, acknowledged |
| content\_items | Library content. Provider-owned or an organization's copy. | kind, audience, sector, event types, title, body or file, source item |
| content\_links | Links content to tasks and sub-tasks. | content, task |
| subscriptions | Billing state per organization. | plan, interval, quantity, status, grace ends, delete after |

Three rules shape the model:

- **A run works from a snapshot.** Starting a run copies the plan’s tasks, owners and contact details as they are at that moment, and turns every due offset into an absolute date and time. Later edits to the plan or the template never change a run in progress or the record of a past one.
- **Templates and plans have the same shape but separate tables.** Both are phases, tasks, sub-tasks, dependencies and notification rules. Templates are visible to every organization; a plan is visible to one, so each has its own set of tables. The authoring interface and the site's customization screen are the same editor with different permissions. The template tables are defined in [Template: Tables and Forms](Recovery%20Platform%20—%20Template%20Tables%20and%20Forms.md).
- **Terminology is stored once and applied on display.** The words live on the organization record, with a site's own word for plan on the site record. Nothing else stores them, so a log entry written when a site was called a school reads correctly after the word changes.

## Architecture and non-functional requirements

The platform continues on the stack the prototype already uses. No production hosting decision has been made.

### Stack

| Layer | Choice | Status |
| --- | --- | --- |
| Web application | Next.js (App Router), React, TypeScript, Tailwind, shadcn/ui | In place |
| Sign-in, organizations, invitations | Clerk, with Google SSO | In place |
| Database | Postgres with Drizzle; row-level security per organization | Schema started |
| Hosting | Vercel, free tier | In place for the prototype; production host open |
| Email and text messages | A transactional email service and an SMS service | To choose |
| Background work | A durable job queue for timers, reminders and escalations | To choose |
| Billing | Stripe subscriptions, or Clerk's billing built on it | To choose |
| File storage | Object storage for library documents and run attachments | To choose |

### Design decisions

- **Sites are rows, not Clerk organizations.** The organization is the Clerk organization and the billing customer. Sites are records inside it, with coordinators scoped to them. This keeps one subscription and one member list per organization. *Assumption; the alternative is one Clerk organization per site.*
- **Terminology is a display layer.** Interface text is written with tokens for organization, site and plan. One helper resolves them from the organization record and, for plan, from the site in view, on the server for pages, notifications and exports. No screen, message or report writes "site" or "organization" as fixed text for tenant users.
- **Time drives the engine.** A scheduler evaluates every running task against its due time once a minute, sends reminders and raises overdue alerts. Dependencies are evaluated the moment a task or sub-task is completed.
- **Notifications are a queue with receipts.** Each message is a row with its own delivery and acknowledgement state, retried on failure and falling back to the second channel.
- **The log is written in the same transaction as the change.** An action that is not logged does not happen.

### Non-functional requirements

| Area | Requirement |
| --- | --- |
| Tenant isolation | No query can return another organization's rows. Enforced in the database, not only in application code. Covered by automated tests. |
| Contact data | Encrypted in transit and at rest. Phone, email and address fields readable only by the roles listed under Protected contact data. |
| Availability | The platform is used on an organization's worst day. Target 99.9% monthly. A running recovery stays readable if notifications or billing are degraded. |
| Phone use | The participant’s task list and the status page work on a phone browser, on a poor connection. |
| Simplicity | A coordinator completes setup without training. Every screen has one primary action. |
| Terminology | Custom words are plain text, limited in length, and escaped wherever shown. Automated tests run the interface with non-default words to catch fixed text. |
| Accessibility | WCAG 2.1 AA. |
| People affected by an event | The platform stores staff and service contacts, not records of the people an event affects. For schools that means no student records, and names of affected students are not entered into tasks or notes. *Assumption; confirm with Cheri and counsel, with FERPA in mind.* |
| Audit | Log entries are immutable and exportable. |
| Backups | Daily, with point-in-time restore. Restoring one organization must not affect others. |

## Delivery phases

Phases are ordered so that Cheri can use the product as early as possible. The only fixed date is the conference in February 2027.

1. **Template studio.** Types of event, recovery roles, templates with phases, tasks, sub-tasks, dependencies and notification rules. Draft and publish. Content library with linking. Gate: Cheri builds one complete template unaided and says what is missing.
2. **Site preparation.** Sites under an organization, coordinator scope, the organization's own terminology, the directory with contact import, role assignment, adopting and adapting a plan, implementation guide and readiness.
3. **Exercises.** Start screen, the run engine, timers, email and text notifications with acknowledgement, the coordinator view, the participant task list, overdue alerts, exercise findings. Gate: a full exercise run end to end with a pilot school. This is the conference demonstration.
4. **Live recovery and record.** Real-event mode with its safeguards, shared status page, announcements, summary report, activity log filters and export.
5. **Commercial.** Subscription, metering, trial, failed-payment states, production hosting, security review.

Phases 1 to 3 are the minimum for the conference. Phase 5 can run in parallel once the billing model is decided. Terminology tokens are used from the first screen built, because adding them to finished screens later costs more.

## Open questions

### Product

- [ ] Do contacts without a login get a personal link to their tasks, or must everyone who acts in a recovery have an account?
- [ ] Which roles need to update the platform, and which only receive information? The meeting said this varies by role; Cheri should supply the list.
- [ ] Do sub-tasks cover what the meeting called sub-playbooks, or are checklists needed later? Checklists were left out of the first release on 16 December 2026.
- [ ] Which tasks are required at every site, and who decides: the provider, or the organization?
- [ ] Should the platform send messages to all families itself, or only prepare them?
- [ ] Who can see the status page during a recovery: participants only, or also people such as the school board?
- [ ] How often should a site exercise, and should the platform enforce it?
- [ ] Does an organization run recoveries that span several sites?
- [ ] Which types of event come first? The mocks assume a violent incident.
- [ ] Are two levels enough, or do some organizations need a third, such as a region above the site or a building below it?
- [ ] Does the provider need its own administrator role for creating, suspending and supporting organizations? If so, under what rules may provider staff open an organization's data, and does the account owner have to approve it?

### Legal and data

- [ ] How long are logs and recovery records kept, and can an organization delete them? The meeting noted that a detailed record can help show the right steps were taken and can also be used in litigation.
- [ ] May names of affected students or families be entered anywhere? The specification assumes not.
- [ ] What terms govern Cheri's content: ownership, licence to the provider, and royalty?

### Commercial

- [ ] What is billed: per site, per member, per identified stakeholder, or a mix with an organization base fee?
- [ ] Trial length, grace period, and how long a suspended organization is kept before deletion.
- [ ] Are templates included, or are some sold as add-ons?
- [ ] For-profit or non-profit. This affects pricing, hosting grants and the payment provider's terms.
- [ ] Production hosting: stay on Vercel, or move to Google Cloud, Azure or AWS, where philanthropic credits may apply.

### Naming

- [ ] Product name. "Recovery Platform" is a working title.
- [ ] Final default names for the roles: account owner, organization administrator, recovery coordinator, recovery participant and contact.
- [ ] Which words beyond organization, site and plan should be changeable: role names, "recovery", "exercise"? Should any of them also be changeable per site?
- [ ] Which sector presets ship first besides K-12 education?
