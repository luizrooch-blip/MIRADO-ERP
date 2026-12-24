import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Galeria } from "./galeria";

export const metadata: Metadata = { title: "Componentes", robots: { index: false } };
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Galeria />;
}
