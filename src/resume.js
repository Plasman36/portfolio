import '@fontsource-variable/rubik/wght.css';
import './ui/font.css';
import './ui/cv.css';
import './ui/page.css';
import { resumeHTML } from './ui/resume.js';
import { icon } from './ui/icons.js';

document.getElementById('cv').innerHTML = `
  <nav class="cv__nav" aria-label="Page">
    <a class="btn" href="./">${icon.left}<span>Back to the islands</span></a>
    <button class="btn btn--main" type="button" id="print">${icon.print}<span>Print or save</span></button>
  </nav>
  ${resumeHTML()}`;
document.getElementById('print').addEventListener('click', () => print());
if (new URLSearchParams(location.search).has('print')) document.fonts.ready.then(() => setTimeout(() => print(), 250));
