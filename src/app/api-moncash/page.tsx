import { SeoGuide, guideMetadata } from "@/components/seo/SeoGuide";
import { guides } from "@/lib/seo-content";

export const metadata = guideMetadata(guides["api-moncash"]);
export default function Page() { return <SeoGuide guide={guides["api-moncash"]} />; }
