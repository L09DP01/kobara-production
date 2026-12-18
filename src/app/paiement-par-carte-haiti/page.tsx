import { SeoGuide, guideMetadata } from "@/components/seo/SeoGuide";
import { guides } from "@/lib/seo-content";

export const metadata = guideMetadata(guides["paiement-par-carte-haiti"]);
export default function Page() { return <SeoGuide guide={guides["paiement-par-carte-haiti"]} />; }
