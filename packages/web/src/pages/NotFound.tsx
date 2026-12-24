import { Page } from "./Page";

export default function NotFound() {
  return (
    <Page narrow>
      <h1>There's nothing here</h1>
      <p>The page may have moved, or the link is incomplete.</p>
      <p className="page-actions"><a className="k-btn k-btn-primary" href="/">Open your library</a><a className="k-btn" href="/docs">Read the docs</a></p>
    </Page>
  );
}
