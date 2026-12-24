import type { Metadata } from "next";
import { Formulario } from "../formulario";

export const metadata: Metadata = { title: "Começar" };
export default function Page() { return <Formulario tipo="comecar" />; }
