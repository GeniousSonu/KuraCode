import { useEffect, useState } from "react";
import { DOCS, docPage, downloadPage } from "../docs";

const files = import.meta.glob<string>(["../../../../{PRIVACY,TERMS,SECURITY,SUPPORT}.md", "../../../../docs/{USER_GUIDE,PRICING,PERMISSIONS,WHATS_NEW}.md", "../../content/*.md"], { query: "?raw", import: "default" });

/** The same page the server sends as plain HTML. Shown by the app when there is no server to ask. */
export default function Doc({ path }: { path: string }) {
  const [html, setHtml] = useState(path === "/download" ? downloadPage() : "");
  useEffect(() => {
    const file = DOCS[path]?.file;
    const load = file && files[file.startsWith("packages/web/") ? `../../${file.slice("packages/web/".length)}` : `../../../../${file}`];
    if (load) void load().then((text) => setHtml(docPage(path, text)));
  }, [path]);
  useEffect(() => {
    if (html && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [html]);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
