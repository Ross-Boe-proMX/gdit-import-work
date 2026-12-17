# Count Project Online projects

The supplied `Projects.json` contains 300 projects and a continuation link, so
it is only the first page, not necessarily the total.

1. In Edge or Chrome, sign in to
   [Project Online](https://emedny.sharepoint.com/sites/pwa/) using your customer account.
2. Open Developer Tools with **F12**, and select **Console**.
3. Open `Count-PolProjects.js` locally, copy its entire contents, paste it into
   the console, and press **Enter**. Follow any browser instructions required
   to allow pasting into the console.
4. Wait for the **Total projects visible to your account** message. If an error
   appears instead, the count is incomplete.

The script uses the signed-in browser session, follows the server's continuation
links, and counts unique project IDs. It makes read-only requests and does not
save project data or credentials. The total reflects what your account can see
through Project Online's reporting API; permissions, reporting delays, and
projects changing during the run can affect the result.

For timesheet actuals and console-app authentication considerations, see
[Querying Project Online timesheet data](./TIME-ENTRIES.md).
For the first-pass source-to-target mapping, see
[Time-entry mapping](./TIME-ENTRY-MAPPING.md).

## Development Dataverse metadata

The development environment's entity metadata query is:

<https://orgfb5f85e8.crm9.dynamics.com/api/data/v9.2/EntityDefinitions>

The local [dataversemetadata.json](./dataversemetadata.json) contains a saved
response from this query. This is Dataverse metadata, separate from the Project
Online `ProjectData` reporting metadata.
