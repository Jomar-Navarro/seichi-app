---
paths:
  - "**/*.tsx"
  - "app/globals.css"
  - "lib/spring.ts"
  - "lib/motion.ts"
---

# Movimento

Storia: `docs/storia/issue-153-movimento-ridotto`, `fase-29a-risposta-al-tocco`.
Il progetto è `docs/design/schede/movimento.md`, con le misure e i momenti; D27 e
D28 nella v2.

1. **Ogni animazione dichiara accanto alla sua definizione cosa fa con
   `prefers-reduced-motion`.**
   - Si ferma con `animation: none` più l'opacità di un fotogramma che
     l'animazione mostra davvero.
   - Oppure resta, con la ragione scritta lì.
   - Niente regola globale che azzera le durate.
2. **Lo splash (`zg-boot-out`) resta anche con il movimento ridotto**: è una
   dissolvenza, e con `animation: none` coprirebbe l'app per sempre.
3. **In Recharts `isAnimationActive` resta su `"auto"`**, che legge da sé il
   movimento ridotto; `false` solo per la stampa.
4. **Gli scorrimenti chiesti da JavaScript passano da `scrollBehavior()`**
   (`lib/motion.ts`). Le transizioni che spostano molto hanno
   `motion-reduce:transition-none`.
5. **Sotto il dito**: `press` per i bottoni pieni e i chip, `press-small` per il
   «+» e le sole icone, `active:bg-selected` per le righe di una lista,
   `active:opacity-70` per il resto. Nessun'altra opacità. Perché: erano tre, e
   l'80 su un bottone scuro non si vedeva (#279).
6. **Mai una curva che parte piano** (`ease-in`), nemmeno uscendo. Un
   `transition-*` senza durata vale già 120 ms con la curva giusta.
7. **Si muove con `transform`, `translate`, `scale` e `opacity`**, mai con
   larghezze o margini; da JavaScript con `element.animate()`, senza `fill`, e
   chiedendo `prefersReducedMotion()`. Mai un ciclo `requestAnimationFrame`.
   Perché: si ferma mentre React monta la pagina, cioè proprio durante il gesto.
   Ciò che si può interrompere usa la molla (`lib/spring.ts`).
