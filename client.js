/**
 * Client half of dsh-dreamcatcher.
 *
 * Registers a root-scoped "捕梦网" entry in the left sidebar and the matching
 * keyed "main" panel. The panel is intentionally a placeholder: it only shows
 * the title and performs no work.
 */
window.__ModuleLoader__.load({
  id: 'dsh-dreamcatcher',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // Prefixed with the package name so it never collides with the key an
    // unrelated "dreamcatcher-dsh" plugin uses for its own main entry.
    const PANEL_ID = 'dsh-dreamcatcher';
    const TITLE = '捕梦网';

    function DreamCatcherIcon({ size = 18 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: false,
          style: { display: 'block', flex: 'none' },
        },
        h('circle', { cx: 12, cy: 9.5, r: 6.75 }),
        h('path', { d: 'M12 2.75 15.8 9.5 12 16.25 8.2 9.5Z' }),
        h('path', { d: 'M8.2 9.5h7.6' }),
        h('path', { d: 'M12 16.25v3' }),
        h('path', {
          d: 'M12 19.2c-1.7.6-2.4 1.9-2.2 3.4 1.5-.4 2.1-1.9 2.2-3.4Zm0 0c1.7.6 2.4 1.9 2.2 3.4-1.5-.4-2.1-1.9-2.2-3.4Z',
          fill: 'currentColor',
          stroke: 'none',
        }),
      );
    }

    function DreamCatcherPage() {
      return h(
        'section',
        {
          'aria-label': TITLE,
          style: {
            boxSizing: 'border-box',
            display: 'flex',
            flex: '1 1 auto',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
            minHeight: '100%',
            padding: '24px',
            color: 'var(--dsw-alias-label-primary, inherit)',
          },
        },
        h(
          'h1',
          {
            style: {
              margin: 0,
              fontSize: '28px',
              fontWeight: 600,
              lineHeight: 1.4,
              letterSpacing: '0.12em',
              textAlign: 'center',
            },
          },
          TITLE,
        ),
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        // Register the panel first so selecting the sidebar entry always resolves.
        ctx.slots.inject('main', () =>
          ctx.slots.register(
            { name: 'main', key: PANEL_ID },
            DreamCatcherPage,
          ),
        );
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 50,
              label: TITLE,
            },
            DreamCatcherIcon,
          ),
        );
      },
    };
  },
});
