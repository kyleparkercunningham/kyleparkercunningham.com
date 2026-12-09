// The strip along the bottom of every prototype: which one this is, and the others.
(function(){
  var path=location.pathname, here=path.indexOf("/p/")===0||path==="/p" ? (path.split("/")[2]||"") : "line";
  var all=[["","index"],["line","Line"],["river","River"],["wander","Wander"],["atlas","Atlas"],["links","Links"],["ask","Ask"],["land","Landings"]];
  var bar=document.createElement("nav"); bar.className="protobar"; bar.setAttribute("aria-label","Prototypes");
  bar.innerHTML="<b>prototypes</b>"+all.map(function(p){
    var href=p[0]==="line"?"/":"/p/"+(p[0]?p[0]+"/":"");
    return '<a href="'+href+'"'+(p[0]===here?' class="here"':'')+'>'+p[1]+'</a>';
  }).join("");
  document.body.appendChild(bar); document.body.style.paddingBottom="2.6rem";
})();
