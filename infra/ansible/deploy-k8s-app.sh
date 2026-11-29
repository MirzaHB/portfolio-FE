#!/bin/bash
set -e

IMAGE="${1:-mirzahb/web-project:latest}"

# minikube was started as root, so use root's kubeconfig
export KUBECONFIG=/root/.kube/config

# 1. Check the cluster is up
kubectl cluster-info
kubectl get nodes

# 2. Create the deployment, or update it to the new image if it already exists
if kubectl get deployment web-project > /dev/null 2>&1; then
  kubectl set image deployment/web-project web-project="$IMAGE"
else
  kubectl create deployment web-project --image="$IMAGE" --port=80
fi

# 3. Expose it as a NodePort service on port 80
if ! kubectl get service web-project > /dev/null 2>&1; then
  kubectl expose deployment web-project --type=NodePort --port=80
fi

# 4. Scale to 3 replicas and wait for the rollout
kubectl scale deployment web-project --replicas=3
kubectl rollout status deployment/web-project --timeout=180s

# 5. Show the results
kubectl get deployments
kubectl get pods -o wide
kubectl get services
echo "Deployment image: $(kubectl get deployment web-project -o jsonpath='{.spec.template.spec.containers[0].image}')"
