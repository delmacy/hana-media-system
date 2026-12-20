function playerDeck({surface,control,find,file,playlist}){
 surface.insertAdjacentHTML("beforeend",`<div class="pl-toast" role="status" hidden></div>
 <div class="pl-deck">
 <div class="pl-summary"><div><small>${S.localURL?"VÍDEO LOCAL":"TEMPORADA "+(S.season+1)+"  ·  EPISÓDIO "+S.episode}</small><h1>${S.localURL?"Meu vídeo":esc(works[S.work][0])}</h1></div>
 ${control("file","Vídeo local")}</div>
 <div class="pl-quick">${S.localURL?"":control("episodes","Episódios")}${control("speed","1×")}${control("notes","Comentários")}${control("more","Extras")}${control("settings","Ajustes")}</div>
 <div class="pl-hint"></div>
 <div class="pl-tray" hidden><div class="pl-cap"><strong></strong>${control("close","Fechar")}</div>
 <section data-pane="notes"><p>Comentários locais desta sessão</p><form><input aria-label="Comentário" maxlength="180" placeholder="Comentar neste momento" required><button>Adicionar</button></form><div class="pl-posts"></div></section>
 <section data-pane="more">${disclosure("Pergunte à HANA","<p>"+(S.localURL?"Sem informações de catálogo para este arquivo.":esc(synopsis(S.work)||"Sem sinopse."))+"</p><small>Resumo do catálogo · demonstração</small>")}${disclosure("Produtos da tela","<p>Nenhum item vinculado a esta cena.</p>")}</section></div></div>`);
 const deck=find(".pl-deck"),tray=find(".pl-tray"),hint=find(".pl-hint"),flash=find(".pl-toast");
 deck.append(file);playlist.dataset.pane="episodes";
 playlist.querySelector('[data-action="playlist-toggle"]')?.remove();
 tray.append(playlist);
 return {deck,tray,hint,flash};
}
