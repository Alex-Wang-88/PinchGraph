import {layout,mountSpace} from './pages/knowledge-space.js';

const $=selector=>document.querySelector(selector);
const theme=$('#theme');
function setTheme(dark){
  document.documentElement.dataset.theme=dark?'dark':'light';
  theme.textContent=dark?'浅色模式':'深色模式';
}
setTheme(matchMedia('(prefers-color-scheme: dark)').matches);
theme.onclick=()=>setTheme(document.documentElement.dataset.theme!=='dark');

const {title,nodes,edges,conflicts}=await (await fetch('./graph.json')).json();
$('h1').textContent=title;
$('#stats').textContent=nodes.length+' 个节点 · '+edges.length+' 条关系';
const picker=$('select');
const byKey=new Map(nodes.map(n=>[n.key,n]));
for(const node of nodes)picker.add(new Option(node.name,node.key));
const space=mountSpace($('.graph'),layout({nodes,edges,conflicts}),nodes[0].key,select);
function select(key){
  space.focus(key);
  showRelations(key);
}
function showRelations(key){
  picker.value=key;
  $('h2').textContent=byKey.get(key).name;
  const related=$('#related');
  related.replaceChildren();
  for(const {from,to,predicate} of edges){
    if(from!==key&&to!==key)continue;
    const other=from===key?to:from;
    const button=document.createElement('button');
    button.textContent=(from===key?'→ ':'← ')+predicate+' · '+byKey.get(other).name;
    button.onclick=()=>select(other);
    related.append(button);
  }
}
picker.onchange=()=>select(picker.value);
showRelations(nodes[0].key);
