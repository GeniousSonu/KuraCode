import { LibraryApp, type InitialAction } from "@kuracode/ui";
import { libraryHost } from "../host";

export default function Library({ action }: { action?: InitialAction }) {
  return <LibraryApp host={libraryHost()} initialAction={action} />;
}
