// Trump order on the home page: show one suit at a time
(function () {
  var box = document.getElementById("trumpChart");
  if (!box) return;
  document.documentElement.classList.add("js");
  var parts = [].slice.call(box.querySelectorAll("[data-suit]")), tabs = document.createElement("div");
  tabs.className = "suit-tabs";
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Choose the trump suit");
  function pick(name) {
    parts.forEach(function (p) { p.hidden = p.dataset.suit !== name; });
    [].forEach.call(tabs.children, function (b) { b.setAttribute("aria-pressed", String(b.dataset.s === name)); });
  }
  parts.forEach(function (p) {
    var b = document.createElement("button");
    b.type = "button";
    b.dataset.s = p.dataset.suit;
    b.textContent = p.dataset.suit;
    b.addEventListener("click", function () { pick(p.dataset.suit); });
    tabs.appendChild(b);
  });
  box.insertBefore(tabs, box.firstChild);
  pick("Hearts");
})();
