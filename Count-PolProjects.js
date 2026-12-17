(async () => {
  const origin = "https://emedny.sharepoint.com";
  const projectPath = "/sites/pwa/_api/ProjectData/Projects";

  if (window.location.origin !== origin) {
    throw new Error(`Open ${origin}/sites/pwa/ and sign in before running this script.`);
  }

  let nextUrl = new URL(`${projectPath}?%24format=json`, origin);
  const visited = new Set();
  const projectIds = new Set();
  let pages = 0;

  while (nextUrl) {
    if (nextUrl.origin !== origin || nextUrl.pathname.toLowerCase() !== projectPath.toLowerCase()) {
      throw new Error("The server returned a continuation link outside the expected Projects endpoint.");
    }
    if (visited.has(nextUrl.href)) {
      throw new Error("The server returned a repeated continuation link; the count is incomplete.");
    }
    visited.add(nextUrl.href);

    const response = await fetch(nextUrl.href, {
      credentials: "same-origin",
      redirect: "error",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      throw new Error(`Project request failed (HTTP ${response.status}). Check your login and access.`);
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error(`Project response was not valid JSON. Check your login and access. ${error.message}`);
    }

    const projects = data && (data.value ?? data.d?.results);
    if (!Array.isArray(projects)) {
      throw new Error("The response did not contain a Projects array; the count is incomplete.");
    }
    for (const project of projects) {
      if (!project || typeof project.ProjectId !== "string" || !project.ProjectId) {
        throw new Error("A project is missing its ProjectId; the count is incomplete.");
      }
      const id = project.ProjectId.toLowerCase();
      if (projectIds.has(id)) {
        throw new Error("A duplicate ProjectId was returned. Projects may have changed; retry the count.");
      }
      projectIds.add(id);
    }

    pages += 1;
    console.log(`Read page ${pages}: ${projects.length} projects; ${projectIds.size} so far.`);

    const continuation = data["odata.nextLink"] ?? data["@odata.nextLink"] ?? data.d?.__next;
    if (continuation == null) {
      nextUrl = null;
    } else {
      if (typeof continuation !== "string" || !continuation.trim()) {
        throw new Error("The server returned an invalid continuation link; the count is incomplete.");
      }
      nextUrl = new URL(continuation, nextUrl);
    }
  }

  console.log(`Total projects visible to your account: ${projectIds.size} (${pages} page(s)).`);
})().catch(error => {
  console.error("Could not complete the Project Online count:", error);
});
