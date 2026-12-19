(function () {
  var saved = localStorage.getItem('ajk_theme');
  if (saved === 'dark') {
    document.documentElement.classList.add('dark');
  }
  var btn = document.getElementById('themeToggle');
  if (btn) {
    btn.addEventListener('click', function () {
      document.documentElement.classList.toggle('dark');
      localStorage.setItem('ajk_theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    });
  }
})();
