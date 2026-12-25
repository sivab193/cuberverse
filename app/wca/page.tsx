import { Navigation } from "@/components/navigation"
import { WcaProfile, type WcaProfileData } from "@/components/wca-profile"
import {
  OWNER_WCA_ID,
  fetchWcaPersonCompetitionsIsr,
  fetchWcaPersonIsr,
  type WcaCompetition,
} from "@/lib/wca"

/** Records only change when a competition happens; an hour is plenty. */
export const revalidate = 3600

export const metadata = {
  title: "WCA Profile",
  description:
    "My official World Cube Association record, live from the WCA API: every competition, every personal best, and zero medals.",
}

/** The WCA API being down must not take the page down with it. */
async function load(): Promise<WcaProfileData> {
  const [info, comps] = await Promise.all([
    fetchWcaPersonIsr(OWNER_WCA_ID).catch(() => null),
    fetchWcaPersonCompetitionsIsr(OWNER_WCA_ID).catch(() => [] as WcaCompetition[]),
  ])
  return { info, comps }
}

export default async function WcaPage() {
  return (
    <div>
      <Navigation />
      <WcaProfile initial={await load()} />
    </div>
  )
}
