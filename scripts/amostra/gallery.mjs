const escape = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");

function card({source,pt,media},i){
  const labels={title:"Título",episode:"Episódio",summary:"Sinopse",genre:"Gênero",country:"País",language:"Idioma da obra",format:"Formato"};
  const pairs=Object.keys(labels).map(key=>`<div><dt>${labels[key]}</dt>
    <dd lang="en">${escape(source[key])}</dd><dd>${escape(pt[key])}</dd></div>`).join("");
  return `<article>
    <video controls playsinline preload="metadata" aria-label="${escape(pt.title)}" poster="${escape(media.poster)}" src="${escape(media.filename)}"></video>
    <section>
      <div class="meta">0${i+1} &nbsp; / &nbsp; ${escape(pt.genre)} · ${escape(pt.country)} · ${escape(pt.year)}</div>
      <h2>${escape(pt.title)}</h2>
      <b>T1 E1 &nbsp;·&nbsp; ${escape(pt.episode)}</b>
      <p>${escape(pt.summary)}</p>
      <details><summary>Comparar com a origem</summary>
        <div class="labels"><span>Fonte simulada</span><span>Acervo · PT-BR</span></div>
        <dl>${pairs}</dl>
        <small>SHA-256 do MP4 conferido após a importação</small>
        <code>${escape(media.checksum)}</code>
      </details>
      <footer><span>00:12 &nbsp; / &nbsp; H.264 + AAC</span><a download href="${escape(media.filename)}">Salvar MP4 ↓</a></footer>
    </section>
  </article>`;
}

export function gallery(entries) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src file:; media-src file:; base-uri 'none'">
  <title>HANA · Quatro paisagens</title>
  <style>
    *{box-sizing:border-box}body{background:radial-gradient(ellipse 80% 500px at 12% 0,#322342,transparent),#100f16;color:#faf7ff;
    margin:0 auto;padding:0 clamp(16px,4vw,64px) 64px;max-width:1350px;font:16px/1.5 system-ui,sans-serif}
    header,footer,.labels{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    header{padding-block:24px;border-bottom:1px solid #ffffff29;font-size:14px}
    strong{letter-spacing:.22em;color:#f3d4ff;font-size:21px}
    a,summary{color:#e0bbff;font-weight:600;text-underline-offset:4px}
    a:hover,summary:hover{color:white}
    h1,h2{letter-spacing:-.045em;line-height:1.08;font-weight:600;margin:12px 0}
    h1{font-size:clamp(38px,6vw,70px)}h2{font-size:clamp(26px,3vw,36px)}
    p{color:#cbc6d6;margin:10px 0 20px}aside{padding:40px 0 20px;max-width:760px}
    .meta,footer,small,.labels{font-size:12px;letter-spacing:.04em;color:#beb4cf}
    .meta{text-transform:uppercase;letter-spacing:.1em;color:#ecbdff;font-weight:600}
    main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,430px),1fr));gap:26px;align-items:start}
    article{min-width:0;overflow:hidden;overflow-wrap:anywhere;border-radius:21px;background:#1e1b27;border:1px solid #ffffff17}
    video{width:100%;display:block;aspect-ratio:16/9;background:black}
    section{padding:clamp(16px,2.4vw,28px)}b{font-weight:500;color:#efe0f9}
    details{border-block:1px solid #ffffff21;font-size:14px}
    summary{cursor:pointer;padding:15px 0}footer{margin-top:18px}footer a{font-size:14px}
    .labels,dl div{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    dl div{padding:9px 0;gap:4px 10px;border-top:1px solid #ffffff17}
    dt{grid-column:span 2;color:#c4b4ce;font-size:12px}dd{margin:0}dd[lang]{color:#c7c3d0}
    code{font-size:12px;display:block;margin:6px 0 16px;color:#d6bbed}
    @media(max-width:480px){body{font-size:15px}.meta{font-size:11px}aside{padding-top:22px}}
  </style></head><body>
  <header><strong>HANA</strong><a href="metadados.json" download>Baixar metadados ↓</a></header>
  <aside><div class="meta">Acervo de teste &nbsp; / &nbsp; Doramas</div><h1>Quatro paisagens</h1>
  <p>Assista aos trechos e compare as fichas em inglês e português. As quatro obras são fictícias. Cada vídeo tem trilha instrumental, sem falas ou legendas. O idioma indicado na ficha pertence à obra simulada.</p>
  <small>Fonte simulada → Revisão em português → Validação da mídia → Catálogo de teste</small></aside>
  <main>${entries.map(card).join("")}</main>
  </body></html>`;
}
