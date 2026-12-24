import type { Metadata } from "next";
import { Formulario } from "../formulario";

export const metadata: Metadata = { title: "Senha nova" };
export default function Page() { return <Formulario tipo="senha" />; }
