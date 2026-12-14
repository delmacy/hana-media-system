// BTN/ELM primitives. All callers supply escaped labels and trusted fixture markup.
function hanaButton(className,attributes,content){return '<button class="'+className+'" '+attributes+'>'+content+'</button>'}
function hanaBadge(className,attributes,content){return '<span class="'+className+'" '+attributes+'>'+content+'</span>'}
