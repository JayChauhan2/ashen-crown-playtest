// Each lesson points to a real control. Players advance at their own pace.
const lessons = [
  {
    title: 'Move your first company',
    text: 'Select a squad, choose Move, then click open ground. On touch, tap the squad and its destination.',
    target: '.command-panel',
    action: 'order',
    done: 'Move order given',
  },
  {
    title: 'Find your supplies',
    text: 'Open the i above a place. Mines earn gold, mills produce timber, and quarries supply stone. Hold a workshop to collect its output.',
    target: '.inspect-pin',
    action: 'inspect',
    done: 'Place inspected',
  },
  {
    title: 'Raise a company',
    text: 'Pick a reinforcement at Dawn Keep. Stonebinders break keeps, kiln crews hit groups, and lantern moths claim land fastest. Rally Point sets where recruits go.',
    target: '.recruits',
    action: 'recruit',
    done: 'Recruitment queued',
  },
  {
    title: 'Take a kingdom',
    text: 'Open the Kingdom atlas and pick a capital. Move troops to its flag to claim it, or offer an alliance. Build a market for gold or a foundry for stone.',
    target: '#atlas-open',
    action: 'atlas',
    done: 'Atlas opened',
  },
  {
    title: 'Keep your army alive',
    text: 'Choose Attack, then a destination to fight along the way. Your commander heals nearby squads. Stonebinders can build a camp where wounded troops recover.',
    target: '.command-panel',
    action: 'fieldcraft',
    done: 'Field order given',
  },
  {
    title: 'Write to Veyra',
    text: 'Choose a ruler or write to everyone. Offer goods or companies in your own words. Read a private draft, then revise it or type “sign”.',
    target: '#chat-toggle',
    action: 'letter',
    done: 'Letter sent',
  },
  {
    title: 'When you’re ready',
    text: 'Hold three capitals for 45 seconds or destroy Dusk Keep. In battle, contest supply caches for gold. Pause to give orders. The ? opens all controls.',
    target: '.scoreboard',
    action: '',
    done: '',
  },
];

export class FieldSchool {
  private index = 0;
  private completed = new Set<number>();
  private card: HTMLElement;

  constructor(
    private root: HTMLElement,
    beginBattle: () => void,
  ) {
    this.card = document.createElement('aside');
    this.card.id = 'field-school';
    this.card.setAttribute('aria-label', 'Battlefield practice');
    this.card.innerHTML = `<small id="lesson-count"></small><h2></h2><p></p><div class="lesson-feedback" role="status"></div><footer><button data-back>Back</button><button data-next></button></footer>`;
    root.append(this.card);
    this.card.querySelector('footer')!.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest('button');
      if (!button) return;
      if (button.hasAttribute('data-back')) this.index--;
      else if (this.index === lessons.length - 1) {
        beginBattle();
        return;
      } else this.index++;
      this.render();
    });
    this.render();
  }

  observe(action: string) {
    if (action === lessons[this.index].action && !this.completed.has(this.index)) {
      this.completed.add(this.index);
      this.render();
    }
  }

  private render() {
    const lesson = lessons[this.index];
    this.root
      .querySelectorAll('.lesson-target')
      .forEach((el) => el.classList.remove('lesson-target'));
    // Place labels live in the battlefield layer beside the HUD.
    this.root
      .parentElement!.querySelector('.world-labels')
      ?.classList.toggle('inspect-lesson', lesson.action === 'inspect');
    this.root.querySelectorAll(lesson.target).forEach((el) => el.classList.add('lesson-target'));
    this.card.querySelector('small')!.textContent =
      `Practice · ${this.index + 1}/${lessons.length} · Veyra holds fire`;
    this.card.querySelector('h2')!.textContent = lesson.title;
    this.card.querySelector('p')!.textContent = lesson.text;
    this.card.querySelector('.lesson-feedback')!.textContent = this.completed.has(this.index)
      ? '✓ ' + lesson.done
      : '';
    this.card.querySelector<HTMLButtonElement>('[data-back]')!.disabled = this.index === 0;
    this.card.querySelector('[data-next]')!.textContent =
      this.index === lessons.length - 1 ? 'Start fresh battle' : 'Next';
  }
}
