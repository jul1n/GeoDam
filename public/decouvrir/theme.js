// Thème clair par défaut, quel que soit le système ; seul le choix fait ici est retenu.
document.documentElement.classList.add("js");
try { if (localStorage.getItem("vitrine-geodam-theme") === "sombre") document.documentElement.dataset.theme = "sombre"; } catch (e) { /* stockage indisponible */ }
