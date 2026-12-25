import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getProjectsOrFallback, Project } from '../../api/project-api';
import { useAuth } from '../../auth/useAuth';
import MahoragaLoader from '../MahoragaLoader';
import Polaroid, { tiltFor } from './Polaroid';
import ProjectLinks from './ProjectLinks';
import './Projects.css';

const Projects: React.FC = () => {
  const { hasCrudRole, getAccessToken } = useAuth();
  const isAdmin = hasCrudRole();
  const [projects, setProjects] = useState<Project[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Admins send their token so drafts come back too.
      const token = isAdmin ? await getAccessToken() : null;
      const list = await getProjectsOrFallback(token);
      if (!cancelled) setProjects(list);
    })();
    return () => { cancelled = true; };
  }, [isAdmin, getAccessToken]);

  return (
    <div className="page projects-page">
      <header className="page-header projects-header">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-intro">Things I've built, and what I learned building them.</p>
        </div>
        {isAdmin && (
          <Link to="/projects/new" className="retry-btn">New project</Link>
        )}
      </header>

      {projects === null ? (
        <MahoragaLoader label="Loading projects…" />
      ) : projects.length === 0 ? (
        <p className="projects-empty">No projects yet.</p>
      ) : (
        <ol className="showcase">
          {projects.map((project, i) => {
            const cover = project.photos[0];
            return (
              <li
                key={project.id}
                className={`showcase-item${cover ? ' has-cover' : ''}${i % 2 ? ' is-flipped' : ''}`}
              >
                {cover && (
                  <Link to={`/projects/${project.id}`} className="showcase-cover" tabIndex={-1} aria-hidden="true">
                    <Polaroid
                      photo={cover}
                      caption={cover.caption || project.title}
                      tilt={tiltFor(i)}
                      eager={i < 2}
                      sizes="(max-width: 800px) 90vw, 420px"
                    />
                  </Link>
                )}

                <div className="showcase-text">
                  <p className="showcase-meta">
                    {!project.published && <span className="draft-badge">Draft</span>}
                    {project.timeframe && <span>{project.timeframe}</span>}
                    {project.photos.length > 1 && (
                      <span>{project.photos.length} photos</span>
                    )}
                  </p>
                  <h2 className="showcase-title">
                    <Link to={`/projects/${project.id}`}>{project.title}</Link>
                  </h2>
                  {project.summary && <p className="showcase-summary">{project.summary}</p>}
                  {project.tech.length > 0 && (
                    <p className="showcase-tech">{project.tech.join(', ')}</p>
                  )}
                  <ProjectLinks project={project} showDetails />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};

export default Projects;
