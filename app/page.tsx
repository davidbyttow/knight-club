import { cookies } from "next/headers";
import { cookie, session } from "../lib/server";
import Club from "./Club";
import { appVersion } from "./version";

export default async function Page() {
  const remembered = !!session((await cookies()).get(cookie)?.value);
  return <Club remembered={remembered} version={appVersion()} />;
}
