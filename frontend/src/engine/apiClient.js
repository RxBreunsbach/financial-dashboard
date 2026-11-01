const API_BASE_URL = "http://localhost:8000";

/**
 * Fetch a single series (or expression) from the backend /query endpoint.
 * Returns { series, range, transform, points: [{ timestamp, value }] }.
 */
export async function fetchSeries(series, range, transform = "none") {
  const url = new URL("/query", API_BASE_URL);
  url.searchParams.set("series", series);
  url.searchParams.set("range", range);
  url.searchParams.set("transform", transform);

  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      body.detail || `Query failed with status ${response.status}`,
    );
  }
  return response.json();
}

export async function fetchDashboard(name) {
  const response = await fetch(new URL(`/dashboards/${name}`, API_BASE_URL));
  if (!response.ok) {
    throw new Error(
      `Could not load dashboard "${name}" (status ${response.status})`,
    );
  }
  return response.json();
}

export async function saveDashboard(name, spec) {
  const response = await fetch(new URL(`/dashboards/${name}`, API_BASE_URL), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(spec),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      body.detail ||
        `Could not save dashboard "${name}" (status ${response.status})`,
    );
  }
  return response.json();
}

/** Fetches a dashboard's documentation (dashboards/{name}.md) describing where
 * each panel's data comes from, how it's calculated, and what it means.
 * Throws an Error with `.status = 404` if no docs exist for this dashboard yet. */
export async function fetchDashboardDocs(name) {
  const response = await fetch(
    new URL(`/dashboards/${name}/docs`, API_BASE_URL),
  );
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const err = new Error(
      body.detail ||
        `Could not load documentation for "${name}" (status ${response.status})`,
    );
    err.status = response.status;
    throw err;
  }
  return response.json();
}
