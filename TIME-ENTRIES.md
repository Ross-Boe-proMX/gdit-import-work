# Querying Project Online timesheet data

This migration uses **Project Online** (POL), not Dynamics 365 Project
Operations. Project Online's `ProjectData` reporting service is not the
Dataverse Web API, and their tables, fields, and user interfaces are not
interchangeable.

> Microsoft states that Project Online retired on September 30, 2026, including
> its reporting endpoints. Confirm that the source is still available, or
> locate an earlier export, before relying on these queries.
> [Retirement guidance](https://learn.microsoft.com/en-us/planner/prepare-for-project-online-retirement)

## Reporting endpoints

For the PWA site in this repository, the reporting service root is
`https://emedny.sharepoint.com/sites/pwa/_api/ProjectData`. Relevant entity
sets include:

| Entity set | Purpose |
| --- | --- |
| `TimesheetLineActualDataSet` | Time-phased timesheet actuals. |
| `Tasks` | Task details for context. |
| `TaskTimephasedDataSet` | Time-phased task data. |
| `TaskBaselines` | Task baseline details. |
| `TaskBaselineTimephasedDataSet` | Time-phased task baseline data. |

These are described in a [Project Online community discussion](https://techcommunity.microsoft.com/discussions/project/pol-tasktimesheet-reporting-tables-/3803119).
Inspect the live reporting metadata at
`https://emedny.sharepoint.com/sites/pwa/_api/ProjectData/$metadata` for the
actual entity sets, properties, types, and relationships. The repository's
`metadata.xml` includes ProjectServer REST timesheet entities, but is not a
substitute for confirming the separate ProjectData reporting metadata. See the
[first-pass time-entry mapping](./TIME-ENTRY-MAPPING.md) for those source
entities and their candidate Project Operations targets.

## Example query

Start with a small read-only request:

```http
GET https://emedny.sharepoint.com/sites/pwa/_api/ProjectData/TimesheetLineActualDataSet?$select=TimesheetLineId,AdjustmentIndex,TimeByDay,ResourceName,ActualWorkBillable,ActualWorkNonBillable&$top=10
Accept: application/json
```

The documented Project Server entity includes those fields and uses
`TimesheetLineId`, `AdjustmentIndex`, and `TimeByDay` as a composite key.
Confirm that the live metadata matches before using the query. Actuals are
time-phased reporting records, not necessarily one row per original time entry.
Validate work units, adjustments, and reporting delays against source records
before importing or summing them.
[Entity reference](https://learn.microsoft.com/en-us/dotnet/api/microsoft.office.project.server.dataservices.timesheetlineactualdata?view=office-project-server)

To narrow an extraction, inspect the metadata for date types and use an
appropriate `$filter` on `TimeByDay`. Follow server-provided continuation
links for a complete result; `$top=10` above intentionally limits the sample.
Treat continuation links as untrusted and verify their destination before
sending credentials.

The suggested fields `projectnumber`, `tasknumber`, `resourceid`, `entrydate`,
`duration`, and `entrystatus` are not established as properties of this
Project Online entity. Use the metadata to identify the relevant relationships,
including `TimesheetLine`, and join to project, task, resource, or status data
only after verifying the keys and semantics. Do not infer approval status from
the existence of an actuals row.

## Authentication and access

The existing browser script uses the signed-in user's session. For a console
app, prefer Microsoft Entra delegated authentication through MSAL and the
system browser, with a token for the SharePoint host. Have the tenant
administrator approve the minimum required delegated permissions and ensure
the user can access the required Project Online reporting data. Use MSAL's
protected token cache where appropriate; do not copy browser cookies, store
passwords, or disable MFA.

App-only access to this specific Project Online endpoint is not established by
SharePoint app-only support alone. Verify it with the customer and Microsoft
before designing an unattended migration around it.
[MSAL desktop guidance](https://learn.microsoft.com/en-us/entra/identity-platform/scenario-desktop-acquire-token)

## Reporting alternatives

If the service remains available and access is permitted, Excel or Power BI
can consume the Project Online OData feed for analysis. Project Operations'
Time Entries UI is a separate product and should not be assumed to provide
access to these Project Online records. Validate counts and totals against an
authoritative source before migration.
