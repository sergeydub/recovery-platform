# Recovery Platform — Terminology

Dec 10, 2026 · Sergey Dub

These are the words Recovery Platform uses in its interface, code and documents, and the few that each organization can replace with its own.

## Glossary

Terms are grouped by area. The requirements that use them are in the [product specification](Recovery%20Platform%20—%20Product%20Specification.md).

### Structure

| Term | Meaning |
| --- | --- |
| Provider | The company that operates Recovery Platform. Its staff maintain the templates and the library. |
| Template author | A provider role. Creates and publishes templates and library content. |
| Host organization | The subscribing customer and the tenant. It sees only its own data. For the first customers, a school district. |
| Site | A place an organization is responsible for: a school, a campus, a branch, a plant. Plans, the directory and recoveries belong to a site. |

### People and access

| Term | Meaning |
| --- | --- |
| Member | A person with a login in an organization. |
| Access role | What a member may do: account owner, organization administrator, recovery coordinator or recovery participant. |
| Account owner | The member who holds the organization's account: subscription, payment, appointing administrators, ownership, closing the organization. Also an organization administrator. |
| Organization administrator | The member who runs the organization day to day: sites, members, terminology. Sees every site. The name follows the organization's own word, for example District administrator. |
| Recovery coordinator | The member responsible for one or more sites. Maintains the directory and plans, and starts and runs exercises and recoveries. |
| Recovery role | The part someone plays in a plan, such as Press liaison. Templates assign tasks to recovery roles; each site assigns the roles to its contacts. One contact can hold several roles. Separate from the access role. |
| Recovery participant | A person with a login who has an assigned task in the recovery process, but has no rights to change how this process goes. |

### Directory

| Term | Meaning |
| --- | --- |
| Directory | A site's inventory of everyone with a part in recovery. |
| Contact | One entry in the directory, with details such as name, email and phone number. A contact may or may not have a login. Contacts exclude parents; schools are assumed to reach them through their existing channels. |
| Person | One kind of contact: an individual. |
| Service | The other kind of contact: an outside body such as a police department, a hospital or a cleanup company. A service can have people under it. |
| Affiliation | The body a contact belongs to, such as a police department. |
| Primary and backup | The first and second contact assigned to a recovery role. |
| Confirmed | The date a contact's details were last checked. |

### Templates and plans

| Term | Meaning |
| --- | --- |
| Type of event | What happened. Types group templates; a template can have one type or none. Examples: violent death on campus, suicide on campus, unexpected or accidental death on campus, suicide off campus, unexpected or accidental death off campus, missing student. There is no built-in type. |
| Template | A general plan written by the provider, usually for one type of event, for sites to copy. Published in numbered versions. |
| Plan | A site's own copy of a template, adapted to its people and resources. |
| Phase | A named group of tasks by time, such as First hour or Days 2 to 3. |
| Task | One action in a template or plan. Owned by one recovery role and due at a set time after the start. |
| Sub-task | A task that belongs to a task. It can have everything a task has, except sub-tasks of its own. |
| Required task | A task a site can reassign but not remove. |
| Dependency | A rule that one task or sub-task waits for another, possibly one with a different owner. |
| Due time | In a template or plan, an offset from the start, such as 2 hours or Day 3. Once a plan is started, an absolute date and time. |
| Ready | The state of a plan in which every task has a reachable owner. Only a ready plan can be started for a real event. |

### Exercises and recoveries

| Term | Meaning |
| --- | --- |
| Exercise | A plan run as a drill. Every screen and message marks it as a drill. |
| Recovery | A plan run for a real event. The Recoveries screen lists exercises too. |
| Run | The internal word for one execution of a plan, exercise or real. Used in code and data, not shown to users. |
| Task status | Waiting, Ready, In progress, Done, Overdue or Skipped. |
| Start notice | The message sent to everyone in a plan when it starts. |
| Acknowledgement | A recipient's confirmation that they received a notice. |
| Status page | The shared view of a running recovery for all its participants. |
| Announcement | A message from the coordinator to all participants in a recovery. |
| Readiness | A score per site, built from its implementation guide, stale contacts (contacts that can no longer be reached) and time since the last exercise. |
| Implementation guide | The guided list that prepares a new site. |

### Content and record

| Term | Meaning |
| --- | --- |
| Library | Curated sample wording and guidance, linked from tasks.  Library can be updated by provider for all tenants. |
| Placeholder | A field in template or library text that is filled in by the organization or the site. |
| Activity log | The permanent record of who did what and when, across preparation, exercises and recoveries. |

## Naming decisions

Each row records a choice made while writing the specification, and the words that were set aside.

| For | Chosen | Set aside | Reason |
| --- | --- | --- | --- |
| The tenant | Organization | School district | The product should fit more than schools. A district sets its own word. |
| A unit under the tenant | Site | School, Department, Location | Recovery is tied to a place. A department is a functional unit. A location reads as an address. |
| The inventory of people and services | Directory | Contacts, Stakeholders, People, Responders, Resources | Contacts reads as an address book. Stakeholders includes families, who are not in it. People leaves out services. Responders suggests emergency response. Resources reads as equipment. |
| One entry in the inventory | Contact | Stakeholder, Participant | Familiar to schools as "emergency contact". Participant is already an access role. |
| The two kinds of contact | Person, Service | Organization | Organization is the tenant. |
| The body a contact belongs to | Affiliation | Organization | Organization is the tenant. |
| The timed sequence of tasks | Playbook | Recovery plan, Protocol, Runbook, Procedure, Workflow | Playbook says prepared actions run by named roles. Plan sounds like a document and collides with the subscription plan. The others are too rigid, too technical or too generic. An organization or site that prefers another word can set it. |
| A step owner's list | Checklist | Sub-playbook | The plain word for what it is. |
| The person who runs a site's recoveries | Recovery coordinator | Sub-administrator | Adopted in the meeting of 5 December 2026. |
| The holder of the organization's account | Account owner | Platform owner, Organization owner | Platform reads as the whole service. Organization owner would change with each organization's word. |

### Changes in version 2

Made on 12 December 2026, with design decisions from 16 December 2026.

| For | Chosen | Replaces | Reason |
| --- | --- | --- | --- |
| The tenant | Host organization | Organization | Says which organization is meant. “Organization” stays as the short form. |
| A site’s copy of a template | Plan | Playbook | Separates the site’s copy from the provider’s template. Playbook is no longer used: the provider’s version is a template, a site’s copy is a plan. |
| One action | Task | Step | Changed in version 2. |
| A task inside a task | Sub-task | Checklist item | A sub-task can have an owner, a due time, dependencies and notifications. One level deep. |
| The owner’s manual list | None in the first release | Checklist | Sub-tasks do the same job. Checklists can be added later if needed. |
| The list that prepares a new site | Implementation guide | Setup checklist | Clearer, and no longer confused with a task’s list. |
| A person with a login and an assigned task | Recovery participant | Participant | Says what they take part in. |

## Open naming questions

- [ ] Product name. "Recovery Platform" is a working title.
- [ ] We could offer to make certain works renamable.  If desired, which once would we consider renamable?
- [ ] Final default names for the roles: account owner, organization administrator, recovery coordinator, participant and contact.
- [ ] If a third level is needed, what is it called: a region above the site, or a building below it?
- [ ] If the provider gets its own administrator role, is it "platform administrator" or "platform owner"?
