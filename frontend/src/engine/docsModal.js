import { marked } from "marked";
import { fetchDashboardDocs } from "./apiClient.js";

/**
 * Adds a "Docs" button to `controlsEl` that opens a modal rendering the
 * dashboard's documentation (dashboards/{name}.md) as HTML: where each
 * panel's data comes from, how it's calculated, and what it means.
 */
export function createDocsButton(controlsEl, dashboardName) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Docs";
  button.className = "docs-toggle";
  controlsEl.appendChild(button);

  let overlay = null;

  function onKeydown(event) {
    if (event.key === "Escape") closeModal();
  }

  function closeModal() {
    overlay?.remove();
    overlay = null;
    document.removeEventListener("keydown", onKeydown);
  }

  async function openModal() {
    overlay = document.createElement("div");
    overlay.className = "docs-overlay";
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeModal();
    });

    const panel = document.createElement("div");
    panel.className = "docs-panel";

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "docs-close";
    closeButton.setAttribute("aria-label", "Close");
    closeButton.textContent = "\u00d7";
    closeButton.addEventListener("click", closeModal);

    const content = document.createElement("div");
    content.className = "docs-content";
    content.textContent = "Loading\u2026";

    panel.append(closeButton, content);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onKeydown);

    try {
      const { content: markdown } = await fetchDashboardDocs(dashboardName);
      content.innerHTML = marked.parse(markdown);
    } catch (err) {
      content.textContent =
        err.status === 404
          ? "No documentation available for this dashboard yet."
          : `Error loading documentation: ${err.message}`;
    }
  }

  button.addEventListener("click", openModal);
}
