// Nos testes todos os heróis começam liberados; os testes das regras de bloqueio desligam o interruptor.
import { beforeEach } from "vitest";
import { liberacao } from "../src/ui/liberacao";

beforeEach(() => { liberacao.personagens = true; });
