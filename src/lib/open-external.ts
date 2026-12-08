// Ouvre une page GitHub de EDC Evolution dans le navigateur par défaut (la webview
// n'a pas d'onglets) : commande Rust limitée au dépôt EDC Evolution.
import { invoke } from "@tauri-apps/api/core";

export const ZEDSUITE_RELEASES_URL = "https://github.com/BugTraqPT-ori/EDC-Evolution/releases";
export const ZEDSUITE_REPO_URL = "https://github.com/BugTraqPT-ori/EDC-Evolution";

export async function openExternal(url: string): Promise<void> {
  try {
    await invoke("open_external_url", { url });
  } catch {
    // hors Tauri (navigateur de dev) : ouvrir dans un onglet
    try {
      window.open(url, "_blank", "noopener");
    } catch {
      /* silencieux */
    }
  }
}
