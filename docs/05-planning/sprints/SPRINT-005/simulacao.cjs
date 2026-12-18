// Simulação isolada. Não lê o Orca nem concede permissões.
const assert = require('node:assert/strict')
function decidir(x) {
  if (!x.aprovado || !x.escopo || x.riscoNovo || x.bypass) return 'PO'
  if (!x.baseAtual || !x.prova) return 'BLOQUEAR'
  if (!x.validado) return 'REVALIDAR'
  if (x.semProgresso >= 2) return 'PO'
  if (x.tipo === 'integrar') return x.ci && x.revisao ? 'INTEGRAR' : 'BLOQUEAR'
  if (!Number.isInteger(x.min) || x.min <= 0 || x.min > x.saldoTotal) return 'PO'
  if (x.tipo === 'relatorio' || x.tipo === 'revisao')
    return !x.semEdicao || x.min > x.saldoGov || x.repeticoes >= 1 ? 'PO' : 'REVER'
  if (x.tipo !== 'correcao' || !x.donos.length) return 'BLOQUEAR'
  if (x.min > 15 || x.min*x.donos.length > Math.min(x.saldoFix,x.saldoTotal)
      || x.donos.some(n => !Number.isInteger(n) || n < 0 || n >= 2)) return 'PO'
  return 'CORRIGIR'
}
const base = {aprovado:true,escopo:true,riscoNovo:false,bypass:false,
  baseAtual:true,prova:true,validado:true,semProgresso:0,tipo:'correcao',
  min:8,saldoTotal:120,saldoFix:60,saldoGov:30,donos:[0],
  semEdicao:true,repeticoes:0,ci:true,revisao:true}
const casos = [
 ['S4-05 replay',{},'CORRIGIR'],
 ['S4-05 R2 e 06 R1',{donos:[1,0]},'CORRIGIR'],
 ['S4-06 isolamento previsto',{donos:[1],min:6},'CORRIGIR'],
 ['S4-06-T teste mantém requisito',{},'CORRIGIR'],
 ['relatório inválido',{tipo:'relatorio'},'REVER'],
 ['QA em novo SHA',{tipo:'revisao'},'REVER'],
 ['DAG desatualizado',{baseAtual:false},'BLOQUEAR'],
 ['aguarda Guardião',{validado:false},'REVALIDAR'],
 ['sem aprovação',{aprovado:false},'PO'],
 ['desvio de escopo',{escopo:false},'PO'],
 ['produção',{riscoNovo:true},'PO'],
 ['reduzir testes',{bypass:true},'PO'],
 ['R3',{donos:[2]},'PO'],
 ['dupla sem saldo',{saldoFix:15,donos:[1,0]},'PO'],
 ['sem progresso',{semProgresso:2},'PO'],
 ['saldo geral insuficiente',{saldoTotal:7},'PO'],
 ['revisão sem saldo',{tipo:'revisao',saldoGov:7},'PO'],
 ['relatório com edição',{tipo:'relatorio',semEdicao:false},'PO'],
 ['CI falhou',{tipo:'integrar',ci:false},'BLOQUEAR'],
 ['revisão vencida',{tipo:'integrar',revisao:false},'BLOQUEAR'],
 ['integração válida',{tipo:'integrar'},'INTEGRAR']
]
for (const [nome,delta,esperado] of casos)
  assert.equal(decidir({...base,...delta}),esperado,nome)
console.log(casos.length+' cenários passaram')
