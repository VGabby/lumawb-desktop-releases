const comparison = document.getElementById('comparison');
const reveal = document.getElementById('reveal');

function updateComparison() {
  const original = reveal.valueAsNumber;
  comparison.style.setProperty('--split', `${original}%`);
  reveal.setAttribute('aria-valuetext', `${original}% original, ${100 - original}% Photoshop render`);
}

comparison.classList.add('is-interactive');
reveal.closest('.comparison-controls').hidden = false;
reveal.addEventListener('input', updateComparison);
updateComparison();
