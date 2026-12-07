// Shared by the landing sketches: load the world, and a few plain helpers.
var Land=(function(){
  var M=["January","February","March","April","May","June","July","August","September","October","November","December"];
  return {
    load:function(fn){ fetch("../world.json").then(function(r){return r.json()}).then(function(w){
      w.workBy={}; w.works.forEach(function(x){w.workBy[x.slug]=x});
      w.talkBy={}; w.talks.forEach(function(x){w.talkBy[x.id]=x});
      fn(w); }); },
    when:function(d){ if(!d) return "undated"; var p=String(d).split("-"); return p.length<3?p[0]:(+p[2])+" "+M[+p[1]-1]+" "+p[0]; },
    pick:function(a){ return a[Math.floor(Math.random()*a.length)]; },
    esc:function(s){ return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]}); },
    still:window.matchMedia("(prefers-reduced-motion: reduce)").matches
  };
})();
