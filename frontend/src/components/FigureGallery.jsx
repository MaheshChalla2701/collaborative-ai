import { createElement } from 'react';
import {
  Basket,
  Branches,
  Cabinet,
  Dish,
  Drawer,
  Elevator,
  Exploded,
  Format,
  Hub,
  Keyboard,
  Laptop,
  Lockers,
  Loupe,
  Padlock,
  Patch,
  Phone,
  Phosphor,
  Plot,
  Plug,
  Query,
  Rail,
  Rebuild,
  Relay,
  Riffle,
  Router,
  Settle,
  Sieve,
  Slow,
  Stack,
  Terminal,
  Terrain,
  Turntable,
  Vault,
} from '@lucasmarkes/hairline/react';
import Icon from './Icon';
import ThemeControl from './ThemeControl';
import './FigureGallery.css';

const FIGURES = [
  ['Riffle', Riffle, 'A tray of cards that answers the pointer.'],
  ['Terrain', Terrain, 'A field of pillars that rises around your pointer.'],
  ['Exploded', Exploded, 'An app window that opens into four layers.'],
  ['Phosphor', Phosphor, 'A dot matrix that paints and fades like phosphor.'],
  ['Slow', Slow, 'Crates on a belt whose clock slows under your pointer.'],
  ['Turntable', Turntable, 'Blocks on a turntable that settles after a flick.'],
  ['Keyboard', Keyboard, 'A sixty-key board with a responsive press.'],
  ['Elevator', Elevator, 'A lift that travels to the floor you point at.'],
  ['Phone', Phone, 'A phone that opens into its component layers.'],
  ['Laptop', Laptop, 'A laptop lid that follows the height of your pointer.'],
  ['Terminal', Terminal, 'Terminal history that lifts around your pointer.'],
  ['Cabinet', Cabinet, 'A rack of blades that pull out in sequence.'],
  ['Branches', Branches, 'A commit graph with a responsive history.'],
  ['Vault', Vault, 'A dial and bolts that answer circular movement.'],
  ['Lockers', Lockers, 'A bank of lockers with one door always responding.'],
  ['Loupe', Loupe, 'A magnifier that drags across a ruled sheet.'],
  ['Padlock', Padlock, 'A shackle that lifts and swings as you approach.'],
  ['Patch', Patch, 'A patch panel whose cables lean away from the pointer.'],
  ['Dish', Dish, 'A dish on a gimbal that follows your aim.'],
  ['Router', Router, 'A router whose antennas lean toward your pointer.'],
  ['Sieve', Sieve, 'Stacked sieves that separate at different heights.'],
  ['Rail', Rail, 'Hangers that rock away as you brush past them.'],
  ['Plug', Plug, 'A plug that reaches toward its socket, then settles back.'],
  ['Query', Query, 'A question mark that turns toward your pointer.'],
  ['Drawer', Drawer, 'A filing cabinet drawer that opens toward your pointer.'],
  ['Basket', Basket, 'A wire basket that tilts and reveals its floor.'],
  ['Plot', Plot, 'A bar chart whose tabs lift as you brush them.'],
  ['Hub', Hub, 'A hub of tiles with a link that turns solid.'],
  ['Relay', Relay, 'A branch network that lights a path hop by hop.'],
  ['Settle', Settle, 'Crooked tiles that settle into a connected tree.'],
  ['Format', Format, 'A file whose lines snap into a clean format.'],
  ['Rebuild', Rebuild, 'A package tree that raises dependent modules together.'],
  ['Stack', Stack, 'A call stack whose frames lift to open the selected one.'],
];

export default function FigureGallery({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="figure-gallery-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="figure-gallery" role="dialog" aria-modal="true" aria-labelledby="figure-gallery-title">
        <header className="figure-gallery-header">
          <div>
            <span className="eyebrow">Interactive library</span>
            <h2 id="figure-gallery-title">A council of <em>small signals.</em></h2>
            <p>Thirty-three pointer-responsive figures from Hairline, tuned to the same quiet visual language as your workspace.</p>
          </div>
          <div className="figure-gallery-actions"><ThemeControl /><button className="icon-button" aria-label="Close figure library" onClick={onClose}><Icon name="close" /></button></div>
        </header>
        <div className="figure-gallery-meta"><span><strong>{FIGURES.length}</strong> figures</span><span>Move your pointer over any card</span><span className="figure-gallery-license">MIT · @lucasmarkes/hairline</span></div>
        <div className="figure-grid">
          {FIGURES.map(([name, Figure, description]) => (
            <article className="figure-card" key={name}>
              <div className="figure-stage" style={{ '--hairline-plate': 'var(--bg-tertiary)', '--hairline-hi': 'var(--accent-primary)', '--hairline-edge': 'var(--text-secondary)', '--hairline-mid': 'var(--text-muted)', '--hairline-lo': 'var(--border-default)', '--hairline-stroke': 0.9 }}>
                {createElement(Figure, { intensity: 0.55, theme: 'auto', play: name === 'Phosphor' || name === 'Slow', label: `${name}: ${description}` })}
              </div>
              <div className="figure-card-copy"><div><h3>{name}</h3><p>{description}</p></div><span className="figure-card-number">{String(FIGURES.findIndex(item => item[0] === name) + 1).padStart(2, '0')}</span></div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
