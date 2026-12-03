import Link from "next/link";
import { ArrowRight } from "lucide-react";

export interface TrialUpgradeBannerData {
  message: string;
  upgradeUrl: string;
}

/** Displays a conversion banner when an anonymous 1-time free trial hits a 403 limit. */
export function TrialUpgradeBanner({ banner }: { banner: TrialUpgradeBannerData | null }) {
  if (!banner) return null;

  return (
    <div
      role="status"
      className="mb-6 p-4 rounded-2xl bg-amber-950/35 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <p className="text-xs text-amber-200 leading-relaxed">{banner.message}</p>
      <Link
        href={banner.upgradeUrl}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs shrink-0"
      >
        계정 전환하고 계속 이용
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}
