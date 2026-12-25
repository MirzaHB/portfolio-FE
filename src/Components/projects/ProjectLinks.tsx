import React from 'react';
import { Link } from 'react-router-dom';
import { Project } from '../../api/project-api';
import './ProjectLinks.css';

interface ProjectLinksProps {
  project: Project;
  /** Adds a link to the project's own page. */
  showDetails?: boolean;
}

/** The row of text links under a project: its page, the live site, code, blog post. */
const ProjectLinks: React.FC<ProjectLinksProps> = ({ project, showDetails = false }) => {
  const { id, liveUrl, repoUrl, blogId } = project;
  if (!showDetails && !liveUrl && !repoUrl && !blogId) return null;

  return (
    <div className="project-links">
      {showDetails && (
        <Link to={`/projects/${id}`} className="project-link">See the project</Link>
      )}
      {liveUrl && (
        <a href={liveUrl} className="project-link" target="_blank" rel="noopener noreferrer">
          Live site<span aria-hidden="true"> ↗</span>
        </a>
      )}
      {repoUrl && (
        <a href={repoUrl} className="project-link" target="_blank" rel="noopener noreferrer">
          Code<span aria-hidden="true"> ↗</span>
        </a>
      )}
      {blogId && (
        <Link to={`/blog/${blogId.replace('.md', '')}`} className="project-link">
          Read the blog post
        </Link>
      )}
    </div>
  );
};

export default ProjectLinks;
