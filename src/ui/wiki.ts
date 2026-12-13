/** The guide's pages and the changelog, bundled into the app from the repository's own files. */
import changelog from "../../CHANGELOG.md?raw";
import { wikiPages } from "../core/wiki";

export const WIKI = wikiPages(import.meta.glob<string>("../../docs/wiki/*.md", { query: "?raw", import: "default", eager: true }));
export const CHANGELOG: string = changelog;
