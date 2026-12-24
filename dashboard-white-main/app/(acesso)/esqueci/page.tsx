import type { Metadata } from "next";
import { Formulario } from "../formulario";

export const metadata: Metadata = { title: "Esqueci a senha" };
export default function Page() { return <Formulario tipo="esqueci" />; }
