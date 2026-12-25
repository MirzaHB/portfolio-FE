import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FALLBACK_PROJECTS, getProject, Project } from '../../api/project-api';
import { useAuth } from '../../auth/useAuth';
import MahoragaLoader from '../MahoragaLoader';
import Markdown from '../common/Markdown';
import Polaroid, { tiltFor } from './Polaroid';
import Lightbox from './Lightbox';
import ProjectLinks from './ProjectLinks';
import './ProjectDetail.css';

type LoadState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; project: Project };

const ProjectDetail: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const { hasCrudRole, getAccessToken } = useAuth();
  const isAdmin = hasCrudRole();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [viewing, setViewing] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });

    (async () => {
      try {
        const token = isAdmin ? await getAccessToken() : null;
        const project = await getProject(id, token);
        if (!cancelled) setState({ status: 'ready', project });
      } catch (err) {
        // The API's own "not found" has an { error } body. A bare 404 means the
        // projects endpoints aren't deployed, so treat it like an outage and use
        // the built-in list, as the /projects page does.
        const response = (err as { response?: { status?: number; data?: { error?: string } } }).response;
        const notFound = response?.status === 404 && !!response.data?.error;
        const fallback = notFound ? undefined : FALLBACK_PROJECTS.find(p => p.id === id);
        if (!cancelled) setState(fallback ? { status: 'ready', project: fallback } : { status: 'missing' });
      }
    })();

    return () => { cancelled = true; };
  }, [id, isAdmin, getAccessToken]);

  if (state.status === 'loading') {
    return <div className="page"><MahoragaLoader label="Loading project…" /></div>;
  }

  if (state.status === 'missing') {
    return (
      <div className="page project-missing">
        <h1>That project isn't here</h1>
        <p>It may have been renamed or removed.</p>
        <Link to="/projects" className="retry-btn">See all projects</Link>
      </div>
    );
  }

  const { project } = state;
  const { photos } = project;

  return (
    <article className="page project-detail">
      <div className="project-detail-top">
        <Link to="/projects" className="project-back">All projects</Link>
        {isAdmin && (
          <Link to={`/projects/${project.id}/edit`} className="project-edit-link">Edit project</Link>
        )}
      </div>

      <header className="project-detail-header">
        <p className="project-detail-meta">
          {!project.published && <span className="draft-badge">Draft</span>}
          {project.timeframe && <span>{project.timeframe}</span>}
        </p>
        <h1 className="project-detail-title">{project.title}</h1>
        {project.summary && <p className="project-detail-summary">{project.summary}</p>}
        {project.tech.length > 0 && (
          <p className="project-detail-tech">{project.tech.join(', ')}</p>
        )}
        <ProjectLinks project={project} />
      </header>

      {photos.length > 0 && (
        <section className={`pinboard pinboard--${Math.min(photos.length, 3)}`} aria-label="Photos">
          {photos.map((photo, i) => (
            <div key={photo.id} className="pinboard-item">
              <Polaroid
                photo={photo}
                tilt={tiltFor(i)}
                onOpen={() => setViewing(i)}
                eager={i < 3}
                sizes="(max-width: 640px) 90vw, (max-width: 1000px) 45vw, 340px"
              />
            </div>
          ))}
        </section>
      )}

      {project.body && (
        <section className="project-writeup markdown-body" aria-label="Write-up">
          <Markdown>{project.body}</Markdown>
        </section>
      )}

      <Lightbox photos={photos} index={viewing} onChange={setViewing} />
    </article>
  );
};

export default ProjectDetail;
