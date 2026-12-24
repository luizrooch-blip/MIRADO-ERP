import type { Metadata } from "next";
import { Ajuda } from "@/components/telas/ajuda";

export const metadata: Metadata = { title: "Ajuda" };
export default function Page() { return <Ajuda />; }
