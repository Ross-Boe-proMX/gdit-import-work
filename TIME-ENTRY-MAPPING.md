# Project Online to Project Operations time-entry mapping

## Scope and evidence

This is a **first-pass mapping**, not an import specification ready for
production. The source is Project Online; the target is the development
Dataverse environment running Project Operations. Projects, project tasks, and
assignments are assumed to exist in the target. Missing resources are to be
created on demand, subject to the identity and validation rules below.

- [`metadata.xml`](./metadata.xml) contains Project Online/SharePoint REST
  metadata, including `PS.TimeSheet`, `PS.TimeSheetLine`, `PS.TimeSheetWork`,
  assignments, and resources. Its first line is browser-generated text before
  the XML. It is **ProjectServer REST metadata**, not the separate
  `ProjectData` reporting schema.
- [`dataversemetadata.json`](./dataversemetadata.json) confirms the target
  tables and entity set names, including `msdyn_timeentry` /
  `msdyn_timeentries`, `msdyn_project`, `msdyn_projecttask`,
  `msdyn_resourceassignment`, and `bookableresource`. It does **not** expand
  attribute or relationship definitions. Candidate target columns below come
  from Microsoft documentation, not from verified target column metadata.
- Source work items are represented under a timesheet line's `Work` collection;
  line `Assignment` is optional in the metadata. These are not necessarily
  equivalent to individual original user-entered intervals.

Microsoft states that Project Online retired on September 30, 2026, including
its APIs. Confirm source access or availability of a sufficiently complete
export before implementation. See [retirement guidance](https://learn.microsoft.com/en-us/planner/prepare-for-project-online-retirement).

## Proposed grain and identity

Start with one target time entry per source `TimeSheetWork` period and
timesheet line, **subject to a decision on work categories** below. Preserve
source timesheet ID, line ID, work `Start` and `End`, and source values in a
migration ledger. Microsoft describes `TimeSheetWork.Id` as the associated
timesheet **line** ID, so do not treat it alone as a unique work-record ID.
Test whether the combined line and period values uniquely identify each item
in the extract; quarantine collisions and retain any additional stable
discriminator needed. If a period becomes multiple target entries, include the
category in the mapping key.

Maintain a durable source-key-to-target-ID ledger for retry and reconciliation.
Do not silently insert a second entry on rerun or assume an alternate key
already exists in Dataverse.

## Field mapping

Target column names are **candidates** until the development environment's
attribute and relationship metadata and create behavior are checked.

| Project Online source | Project Operations target | First-pass rule |
| --- | --- | --- |
| `TimeSheetLine.Id`, `TimeSheetWork.Start`, `End` | Migration ledger; target `msdyn_timeentryid` | Correlate via the ledger; let Dataverse generate the target ID unless an approved deterministic-ID strategy is verified. Do not copy the line ID as the time-entry ID. |
| `TimeSheetWork.Start` | `msdyn_date` | Use as the candidate work date. Verify the source period semantics, time zone, and target date behavior before conversion; preserve the original value. |
| Work duration fields | `msdyn_duration` | Candidate target unit is integer minutes. Source `*Milliseconds` values are milliseconds: divide the selected value by 60,000 **only after resolving category overlap**. For example, 28,800,000 ms is 480 minutes. Reject or explicitly resolve fractions of a minute, negatives, and out-of-range values; do not silently round. |
| `TimeSheetWork.Start`, `End` | `msdyn_start`, `msdyn_end` | Do not blindly map both: they may describe a reporting period, not the actual contiguous hours. Microsoft documents that date plus duration creates an entry starting at midnight; validate whether that representation and time-zone behavior are acceptable. |
| `TimeSheetWork.Comment` | `msdyn_description` | Candidate internal description. Preserve the line comment separately if distinct; confirm target length and handling before any truncation. Do not infer that either comment is customer-facing. |
| `TimeSheetLine.Comment` | Ledger or approved custom field | Preserve the line-level comment; do not overwrite a different work-level comment. Map to a target field only after its meaning and length are agreed. |
| `TimeSheetLine.Assignment.Task.Id` | `msdyn_projecttask` lookup | Resolve through the existing source-task-to-target-task crosswalk. Verify that the task belongs to the resolved project. Do not match on task name alone. |
| Project associated with the source assignment/task | `msdyn_project` lookup | Resolve the source project ID from the extraction context or a verified relationship, then use the existing project crosswalk. The provided line metadata exposes `ProjectName`, not a project ID directly. Never match on name alone. |
| Source resource email; `Assignment.Resource.EnterpriseResource.Id`, where available | `msdyn_bookableresource` lookup | Resolve by email through a user first, then a contact if no user exists, as described below. Record the source-resource-to-target mapping. Confirm resource identity when the assignment or enterprise resource relationship is absent. |
| `TimeSheetLine.Assignment.Id` | Existing assignment crosswalk / ledger | Resolve and validate the existing target assignment against project, task, and resource. A direct time-entry assignment lookup has **not** been confirmed; do not invent one. |
| `TimeSheetLine.Status` and `TimeSheet.Status` | `msdyn_entrystatus` | Preserve both source values. Build an approved transition policy after verifying source enum meanings and target options. Do not equate sheet and line statuses or write Approved merely to mimic history. |
| `TimeSheetLine.LineClass` | `msdyn_type` or other classification | Determine whether the line is project work, administrative time, absence, etc. For confirmed ordinary project work, candidate type is Work; map other categories only after reviewing target options and business rules. |
| `TimeSheetWork.NonBillableWorkMilliseconds`, `OvertimeWorkMilliseconds`, `NonBillableOvertimeWorkMilliseconds` | Classification, potentially multiple entries or retained source data | Preserve each value. Determine whether these values overlap with `ActualWorkMilliseconds` and each other; establish billable/overtime rules before calculating totals or splitting rows. Do not add them together by assumption. |
| `TimeSheetWork.PlannedWorkMilliseconds` | No time-entry duration mapping | Planned work is not actual time. Retain for reconciliation if needed, not as imported actual duration. |
| `TimeSheet.Total*`, `TimeSheetLine.TotalWork*` | Reconciliation only | Use source totals to validate extracted detail, not as additional time entries. |
| Resource role, organizational unit, transaction category, time source | Candidate target fields/defaults | Derive only from verified source data or an approved target rule. Determine whether required for project pricing, submission, and approval; do not silently invent them. |

`ProjectName` and `TaskName` are useful diagnostics, not durable identifiers.
The metadata also includes `ActualWork`, `NonBillableWork`, `OvertimeWork`,
and `NonBillableOvertimeWork` as formatted strings and corresponding
`TimeSpan` properties; prefer validated numeric millisecond values over parsing
display strings.

## Resource resolution and on-demand creation

1. Use the source enterprise resource's `Email` to find a Dataverse user.
   Require a unique match. If found, find the bookable resource associated with
   that user; if none exists, create one associated with the user.
2. Only if no user matches, search contacts by the same email. Require a unique
   match. If found, find the bookable resource associated with that contact; if
   none exists, create one associated with the contact.
3. If neither a user nor a contact matches, create a contact and then a
   bookable resource associated with that contact. Source `Name` is a
   candidate for the resource name. Verify target email fields, resource
   types, association navigation properties, and required fields against live
   metadata before implementation; do not create an Entra user.
4. Persist the source-resource-to-target mapping and make creation safe
   against retries and concurrent workers. A previously recorded mapping can
   support retries but must be checked for consistency. Stop for missing
   email, multiple matching users, contacts, or bookable resources, or failed
   creation rather than guessing or creating duplicates. Do not fall back to
   a contact when the user lookup is ambiguous.
5. Validate that the existing target assignment refers to the same resolved
   resource. If the assignment already exists but its resource is missing or
   inconsistent, stop and investigate; do not assume creating a resource
   repairs the assignment or create a new assignment implicitly.

Some administrative or unassigned lines may have no `Assignment`. Determine
the timesheet owner's resource identity from a verified source relationship or
export for those cases; do not assume the timesheet creator is the owner.
Quarantine unresolved lines.

## Target behavior and validation gates

- Inspect target columns, required levels, create/update validity, choice
  values, lengths, lookup targets, and navigation properties. A starting query:

  ```http
  GET https://orgfb5f85e8.crm9.dynamics.com/api/data/v9.2/EntityDefinitions(LogicalName='msdyn_timeentry')/Attributes?$select=LogicalName,SchemaName,AttributeType,RequiredLevel,IsValidForCreate,IsValidForUpdate
  ```

  Query lookup relationships and picklist option metadata separately, plus
  `bookableresource` attributes. Confirm `@odata.bind` navigation property
  names from the target Web API metadata; logical names are not automatically
  navigation-property names. See [query table definitions](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/query-metadata-web-api).
- Microsoft documents that `msdyn_start`, `msdyn_end`, and `msdyn_duration`
  are linked, and that date plus duration starts at midnight. Verify the
  target's time source, time zones, validation plugins, and treatment of
  midnight for historical dates. Do not claim to reconstruct actual clock
  times from daily totals.
- Preserve historical statuses and decide whether the desired result is
  historical display, approvals, or financial actuals. Approval can create
  cost and unbilled sales actuals; importing time entries and separately
  migrating actuals may duplicate financials. Directly setting a status is
  not proof that the required approvals or actuals were created. Agree a
  supported migration/approval approach before production writes.
- Pilot representative regular, nonbillable, overtime, mixed, unassigned,
  missing-resource, and non-approved cases. Reconcile source counts and work
  totals by project, resource, date, and category; record rejects and
  corrections. Test a retry, category splits, time-zone boundaries, and
  target-side side effects.

## References

- [Project Server TimeSheetWork REST reference](https://github.com/OfficeDev/Project-docs-pr/blob/main/project/api/TimeSheetWork.md)
- [Project Server TimeSheetLine REST reference](https://github.com/OfficeDev/Project-docs-pr/blob/main/project/api/TimeSheetLine.md)
- [Project Operations time-entry extension behavior](https://learn.microsoft.com/en-us/dynamics365/project-operations/time/customize-weekly-time-entry-grid)
- [Project Operations time-entry data model](https://learn.microsoft.com/en-us/common-data-model/schema/core/applicationcommon/foundationcommon/crmcommon/projectcommon/projectserviceautomation/timeentry)
- [Actuals and transaction origins](https://learn.microsoft.com/en-us/dynamics365/project-operations/actuals/linkingactuals)
