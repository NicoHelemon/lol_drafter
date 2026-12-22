import { lazy, Suspense, useEffect, useLayoutEffect, useState, useRef } from 'react';
import { Icon } from '../guide/Icon';
import { Body } from '../guide/Media';
import { Search } from '../guide/GuideSearch';
import { categories, type Category } from '../guide/model';
import { chapters, groups, current, lookup } from '../guide/search';
import './guide.css';

const Practice = lazy(() => import('../guide/Practice'));
const hash = () => location.hash.slice(1);
export default function UserGuide() {
  const [route, setRoute] = useState(hash);
  const item = current(route);
  const [expanded, expand] = useState<Category | null>(item.category),
    [drawer, show] = useState(false);
  const title = useRef<HTMLHeadingElement>(null),
    contents = useRef<HTMLButtonElement>(null);
  const last = useRef(route);
  useEffect(() => {
    const change = () => setRoute(hash());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useLayoutEffect(() => {
    document.title = (route === 'practice' ? 'Practice' : item.name) + ' | User guide | Draftroom';
    expand(item.category);
    show(false);
    window.scrollTo(0, 0);
    if (last.current !== route) title.current?.focus({ preventScroll: true });
    last.current = route;
  }, [route, item]);
  useLayoutEffect(() => {
    if (expanded === item.category) {
      const link = document.querySelector<HTMLElement>('.manual [aria-current="page"]');
      const nav = document.getElementById('contents');
      if (link && nav && link.offsetHeight) {
        const top = link.getBoundingClientRect().top - nav.getBoundingClientRect().top;
        if (top < 0 || top + link.offsetHeight > nav.clientHeight)
          nav.scrollTop += top - nav.clientHeight / 2;
      }
    }
  }, [item, expanded, drawer]);
  function navigate(id: string) {
    location.hash = id;
    show(false);
    if (route === id) {
      expand(item.category);
      title.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  if (route === 'practice')
    return (
      <Suspense
        fallback={
          <main role="status">
            Opening practice… <a href="#pick">Exit practice</a>
          </main>
        }
      >
        <Practice />
      </Suspense>
    );
  return (
    <div className="manual">
      <header>
        <div className="wrap">
          <a className="wordmark" href="/" aria-label="Back to Draftroom">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 1L23 12L12 23L1 12Z M12 6L18 12L12 18L6 12Z"
                fill="none"
                stroke="#f2ce87"
                strokeWidth="1.6"
              />
              <path d="M12 7L17 12L12 17Z" fill="#f2ce87" />
            </svg>
            <span>
              DRAFT<em>ROOM</em>
            </span>
          </a>
          <i />
          <a className="guide-title" href="#pick">
            User guide
          </a>
          <div className="fill" />
          <Search navigate={navigate} />
        </div>
      </header>
      <main
        className="wrap doc"
        onKeyDown={(e) => {
          if (drawer && e.key === 'Escape') {
            show(false);
            contents.current?.focus();
          }
        }}
      >
        <button
          className="drawer"
          ref={contents}
          aria-expanded={drawer}
          aria-controls="contents"
          onClick={() => show(!drawer)}
        >
          <Icon name="list" />
          Contents
          <span className="fill" />
          <Icon name="down" />
        </button>
        <nav id="contents" className={'side' + (drawer ? ' show' : '')} aria-label="Guide chapters">
          {chapters.map((category) => (
            <div key={category}>
              <button
                className={'group' + (expanded === category ? ' expanded' : '')}
                aria-expanded={expanded === category}
                onClick={() => expand(expanded === category ? null : category)}
              >
                <Icon name={category} size={18} />
                {categories[category]}
                <span className="fill" />
                <Icon name="down" size={15} />
              </button>
              {expanded === category && (
                <div className="navlist">
                  {groups[category].map((a) => (
                    <a
                      key={a.id}
                      aria-current={item.id === a.id ? 'page' : undefined}
                      href={'#' + a.id}
                      onClick={(e) => {
                        if (route === a.id && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                          e.preventDefault();
                          navigate(a.id);
                        }
                      }}
                    >
                      {a.name}
                      {a.video && (
                        <>
                          <span className="fill" />
                          <Icon name="play" size={13} />
                        </>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <article key={item.id}>
          <div className="crumb">
            <Icon name={item.category} />
            {categories[item.category]}
            <Icon name="right" size={14} />
            <span>{item.name}</span>
          </div>
          <h1 tabIndex={-1} ref={title}>
            {item.title}
          </h1>
          <Body item={item} />
          <section className="related">
            <h2>Related questions</h2>
            {item.related.map((id) => (
              <a key={id} href={'#' + id}>
                {lookup.get(id)?.title}
                <span className="fill" />
                <Icon name="right" size={15} />
              </a>
            ))}
          </section>
        </article>
      </main>
    </div>
  );
}
