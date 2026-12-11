# Diligências · Reativação DIEF (protótipo independente)

Aplicativo móvel de apoio à instrução de pedidos de reativação de inscrição estadual em Roraima. Não é sistema oficial da SEFAZ-RR.

## Funções
- Empresas com CNPJ, IE, SEI, CNAE, endereço e hipótese de suspensão/baixa;
- Registro de múltiplas diligências por empresa, inclusive no mesmo dia;
- Checklist de vistoria física, fotografias com categoria e observações;
- Conferência manual de GIM, PGDAS-D, EFD, DSOT, desembaraço, CNPJ/JUCERR, FAC e art. 120;
- Proposta fundamentada de manifestação, sem decisão ou deferimento automático;
- Relatório imprimível via navegador (Salvar como PDF);
- Cofre local cifrado AES-256-GCM, senha derivada por PBKDF2, backup cifrado e operação offline da interface.

## Proteção de dados
- Vercel hospeda **apenas código estático**. Não há backend, conta de usuários, integração com SIAT/DSOT ou armazenamento remoto de fotos/processos.
- Cada dispositivo mantém seu próprio cofre no IndexedDB, com senha local. Não existe recuperação de senha ou sincronização entre aparelhos. Ao limpar dados do navegador, registros podem desaparecer.
- Mesmo com criptografia local, **não utilizar com dados fiscais sigilosos ou fotos de diligências reais sem autorização para essa forma de custódia**. Trata-se de protótipo experimental.
- Para uso multiusuário real, migrar a dados/infraestrutura autorizados, autenticação individual, trilha de auditoria e backups institucionais.

## Fontes jurídicas
RICMS-RR (Decreto 4.335-E/2001), arts. 120, 124, 129, 132 e 133; procedimentos de reativação disponíveis na área de atendimento cadastral da SEFAZ-RR. A ficha é apoio ao parecer, não substitui os autos do SEI ou a decisão da autoridade competente.
