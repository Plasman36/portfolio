// Phosphor Icons, bold weight.
import soundOn from '@phosphor-icons/core/assets/bold/speaker-high-bold.svg?raw';
import soundOff from '@phosphor-icons/core/assets/bold/speaker-slash-bold.svg?raw';
import close from '@phosphor-icons/core/assets/bold/x-bold.svg?raw';
import mail from '@phosphor-icons/core/assets/bold/envelope-simple-bold.svg?raw';
import github from '@phosphor-icons/core/assets/bold/github-logo-bold.svg?raw';
import file from '@phosphor-icons/core/assets/bold/file-text-bold.svg?raw';
import print from '@phosphor-icons/core/assets/bold/printer-bold.svg?raw';
import copy from '@phosphor-icons/core/assets/bold/copy-bold.svg?raw';
import check from '@phosphor-icons/core/assets/bold/check-bold.svg?raw';
import left from '@phosphor-icons/core/assets/bold/caret-left-bold.svg?raw';
import right from '@phosphor-icons/core/assets/bold/caret-right-bold.svg?raw';
import play from '@phosphor-icons/core/assets/bold/play-bold.svg?raw';
import pause from '@phosphor-icons/core/assets/bold/pause-bold.svg?raw';

const svg = (s) => s.replace('<svg ', '<svg aria-hidden="true" focusable="false" ');
export const icon = Object.fromEntries(
  Object.entries({ soundOn, soundOff, close, mail, github, file, print, copy, check, left, right, play, pause }).map(([k, v]) => [k, svg(v)])
);
