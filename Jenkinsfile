pipeline {
    agent any

    triggers {
        githubPush()
    }

    options {
        disableConcurrentBuilds()
    }

    environment {
        DOCKER_IMAGE = 'mirzahb/web-project'
        IMAGE_TAG    = "v${BUILD_NUMBER}"
        // public client id (already in the site's js), the app won't load without it
        VITE_MSAL_CLIENT_ID = '66619e58-2ae8-4228-ba4e-f3962c1d3ca7'
        // send api calls through nginx's /api proxy (same as the Dockerfile default)
        VITE_API_BASE_URL = '/api'
        ANSIBLE_HOST_KEY_CHECKING = 'False'
    }

    stages {
        stage('1. GitHub Webhook Trigger') {
            steps {
                echo "Branch: ${env.GIT_BRANCH}"
                sh 'git log -1 --pretty="Commit %h by %an: %s"'
            }
        }

        stage('2. Build') {
            steps {
                // build inside the same node image the Dockerfile uses
                sh '''
                    docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e VITE_MSAL_CLIENT_ID -e VITE_API_BASE_URL \
                        -v "$WORKSPACE":/app -w /app node:22-alpine \
                        sh -c "npm ci && npm run build"
                    ls -la dist
                '''
            }
        }

        stage('3. Selenium Tests') {
            steps {
                // serve the build with our nginx.conf and run the selenium tests against it
                // (uses the server's IP like the real deployment, so sign-in is skipped over http)
                sh '''
                    docker rm -f binterest-test || true
                    docker run -d --name binterest-test -p 8081:80 \
                        -v "$WORKSPACE/dist":/usr/share/nginx/html:ro \
                        -v "$WORKSPACE/nginx.conf":/etc/nginx/conf.d/default.conf:ro \
                        nginx:alpine
                    sleep 5

                    python3 -m venv .venv
                    .venv/bin/pip install -q -r tests/requirements.txt
                    BASE_URL=http://$(hostname -I | awk '{print $1}'):8081 .venv/bin/pytest tests -v --junitxml=selenium-results.xml
                '''
            }
            post {
                always {
                    junit 'selenium-results.xml'
                    sh 'docker rm -f binterest-test || true'
                }
            }
        }

        stage('4. Docker Build & Push') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub-creds',
                                                  usernameVariable: 'DOCKERHUB_USER',
                                                  passwordVariable: 'DOCKERHUB_TOKEN')]) {
                    sh '''
                        docker build --build-arg VITE_MSAL_CLIENT_ID -t $DOCKER_IMAGE:$IMAGE_TAG -t $DOCKER_IMAGE:latest .
                        echo "$DOCKERHUB_TOKEN" | docker login -u "$DOCKERHUB_USER" --password-stdin
                        docker push $DOCKER_IMAGE:$IMAGE_TAG
                        docker push $DOCKER_IMAGE:latest
                        docker logout
                    '''
                }
            }
        }

        stage('5. Terraform: Deploy Server') {
            steps {
                dir('infra/terraform') {
                    sh '''
                        mkdir -p /var/lib/jenkins/terraform-state
                        terraform init -input=false
                        terraform apply -auto-approve -input=false
                        terraform output
                    '''
                    script {
                        env.APP_SERVER_IP        = sh(script: 'terraform output -raw instance_private_ip', returnStdout: true).trim()
                        env.APP_SERVER_PUBLIC_IP = sh(script: 'terraform output -raw instance_public_ip', returnStdout: true).trim()
                    }
                }
            }
        }

        stage('6. Ansible: Configure Server') {
            steps {
                writeFile file: 'infra/ansible/app_inventory.ini',
                          text: "[app]\n${env.APP_SERVER_IP} ansible_user=ubuntu\n"
                sh 'ansible-playbook -i infra/ansible/app_inventory.ini infra/ansible/configure-server.yml'
            }
        }

        stage('7. Run Container') {
            steps {
                sh 'ansible-playbook -i infra/ansible/app_inventory.ini infra/ansible/run-container.yml -e image=$DOCKER_IMAGE:$IMAGE_TAG'
            }
        }

        stage('8. Kubernetes Orchestration') {
            steps {
                // uses /etc/ansible/hosts, [test] = ansible-node2 with minikube
                sh 'ansible-playbook infra/ansible/deploy-k8s.yml -e image=$DOCKER_IMAGE:$IMAGE_TAG'
            }
        }
    }

    post {
        success {
            echo "Docker container: http://${env.APP_SERVER_PUBLIC_IP}/"
            echo "Kubernetes:       http://16.59.214.84:32131/"
        }
        always {
            sh 'docker image prune -f || true'
        }
    }
}
