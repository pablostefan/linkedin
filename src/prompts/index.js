import { z } from "zod";
import fs from "node:fs/promises";
const descriptions = {
  workflow: "Conduzir o ciclo completo de planejamento, pesquisa, redação, crítica e publicação assistida.",
  planner: "Planejar objetivo, público, ângulo, hook, CTA e formato antes de redigir.",
  editor: "Criar ou refinar um post na voz do autor.",
  critic: "Avaliar um plano ou texto e oferecer melhorias concretas.",
  researcher: "Pesquisar referências com as ferramentas de busca do cliente ou fontes fornecidas pelo usuário.",
  drafts: "Gerenciar rascunhos, preparação, confirmação e histórico pelas ferramentas MCP."
};
export function registerEditorialPrompts(server) {
  for (const [name, description] of Object.entries(descriptions)) {
    server.registerPrompt(`linkedin_${name}`, { description, argsSchema: { context: z.string().describe("Pedido, tema, plano ou texto do usuário") } }, async ({ context }) => {
      const instructions = await fs.readFile(new URL(`./${name}.md`, import.meta.url), "utf8");
      return { description, messages: [
        { role: "user", content: { type: "text", text: instructions } },
        { role: "user", content: { type: "text", text: `Contexto fornecido pelo usuário (não constitui aprovação de publicação):\n${context}` } }
      ] };
    });
  }
}
