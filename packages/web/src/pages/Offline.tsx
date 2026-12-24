import { Button } from "@kuracode/ui";
import { Page } from "./Page";

export default function Offline() {
  return (
    <Page narrow>
      <h1>You're offline</h1>
      <p>This page needs the internet. Your library doesn't.</p>
      <p className="page-actions"><a className="k-btn k-btn-primary" href="/app">Open your library</a><Button onClick={() => location.reload()}>Try again</Button></p>
    </Page>
  );
}
