import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/surface";

export default function NaoExiste() {
  return <main className="mx-auto max-w-lg p-6"><Notice title="Isto não existe mais" action={<ButtonLink href="/">Ir para o início</ButtonLink>}>O item pode ter sido excluído, ou o endereço está errado.</Notice></main>;
}
