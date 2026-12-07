import { borders, capitals, district } from '../sim/kingdoms';
import type { State } from '../sim/types';
export function atlasMarkup(sites: State['sites']) {
  const regions = capitals
    .map((c) => {
      const points = borders(c)
        .map((p) => p.x + ',' + p.z)
        .join(' ');
      const towns = sites
        .filter((t) => t.kind !== 'seat' && district(t).id === c.id)
        .map(
          (t) =>
            `<image x="${t.x - 2.75}" y="${t.z - 2.75}" width="5.5" height="5.5" href="/companies/${{ keep: 'home', forge: 'kiln', mine: 'gold', mill: 'timber', quarry: 'stone', seat: 'crown' }[t.kind]}.png"><title>${t.name}</title></image>`,
        )
        .join('');
      const routes = sites
        .filter((t) => t.kind !== 'seat' && district(t).id === c.id)
        .map(
          (t) =>
            `<path d="M${c.x},${c.z} Q${(t.x + c.x) / 2 + 1.3},${(t.z + c.z) / 2 - 1.6} ${t.x},${t.z}" class="atlas-road"/>`,
        )
        .join('');
      return `<g data-capital="${c.id}" tabindex="0" role="button" aria-label="Inspect ${c.name}"><polygon points="${points}" fill="#${c.tint.toString(16)}"/><g clip-path="url(#clip-${c.id})">${routes}${towns}</g><circle cx="${c.x}" cy="${c.z}" r="2.3"/><image x="${c.x - 1.95}" y="${c.z - 2.1}" width="3.9" height="3.9" href="/companies/crown.png"/><text x="${c.x}" y="${c.z + 4.8}">${c.name}</text></g>`;
    })
    .join('');
  return `<section id="atlas" hidden aria-label="Kingdom atlas"><header><div><h2>The Five Kingdoms</h2></div><button id="atlas-close" aria-label="Close kingdom atlas">×</button></header><svg viewBox="-49 -34 98 68" aria-label="Territories"><defs>${capitals
    .map(
      (c) =>
        `<clipPath id="clip-${c.id}"><polygon points="${borders(c)
          .map((p) => p.x + ',' + p.z)
          .join(' ')}"/></clipPath>`,
    )
    .join(
      '',
    )}</defs>${regions}</svg><div class="atlas-build"><button data-realm="envoy">Offer alliance · 150 gold, 20 timber</button><button data-realm="market" title="Earn 2 extra gold per second">Market · +2 gold/s</button><button data-realm="foundry" title="Produce 1.5 extra stone per second">Foundry · +1.5 stone/s</button><small id="charter-cost"></small></div><footer><p id="district-detail"></p><button id="atlas-write">Write to ruler</button><button id="atlas-focus">View capital ↗</button></footer></section>`;
}
export function atlasDetail(s: State, id: string) {
  const seat = s.sites.find((t) => t.id === id)!;
  const owner =
    seat.owner === 'neutral'
      ? 'Independent'
      : seat.owner === 'player'
        ? 'Your kingdom'
        : 'Veyra’s kingdom';
  return seat.name + ' · ' + owner;
}
