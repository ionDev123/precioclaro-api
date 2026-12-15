# Despliegue Kubernetes

Estos manifiestos despliegan la web React y la API NestJS. PostgreSQL se considera un servicio administrado externo; no se ejecuta una base de datos de produccion dentro del cluster.

## Requisitos

- Cluster Kubernetes y `kubectl` configurado.
- Ingress controller NGINX.
- Secret TLS `precio-claro-tls` para el host del Ingress (manual o gestionado por cert-manager).
- PostgreSQL administrado con TLS/red permitida desde el cluster.
- Un dominio HTTPS real. Reemplaza `precio-claro.example` en `configmap.yaml` e `ingress.yaml` por el mismo host.
- Imágenes `precio-claro-api:local`, `precio-claro-api-migrate:local` y `precio-claro-web:local` disponibles en todos los nodos o publicadas en un registry.

## Construir imágenes

Desde la raíz del workspace:

```bash
docker build -f precioclaro-api/Dockerfile --target runtime -t precio-claro-api:local precioclaro-api
docker build -f precioclaro-api/Dockerfile --target migrate -t precio-claro-api-migrate:local precioclaro-api
docker build -f precioclaro-web/Dockerfile -t precio-claro-web:local precioclaro-web
```

Para un cluster remoto, etiqueta y publica las tres imágenes en un registry y actualiza `image` e `imagePullPolicy` en los manifiestos.

## Crear secreto

No guardes credenciales en Git ni en el ConfigMap. Crea el secret en el namespace esperado; usa valores propios:

```bash
kubectl create namespace precio-claro
kubectl -n precio-claro create secret generic precio-claro-api-secrets \
  --from-literal=DATABASE_URL='postgresql://USER:PASSWORD@HOST:5432/DB?sslmode=require' \
  --from-literal=ADMIN_EMAIL='owner@example.com' \
  --from-literal=ADMIN_PASSWORD='REEMPLAZAR_POR_UNA_CLAVE_FUERTE' \
  --from-literal=SMTP_HOST='smtp.example.com' \
  --from-literal=SMTP_USER='REEMPLAZAR' \
  --from-literal=SMTP_PASSWORD='REEMPLAZAR' \
  --from-literal=MAIL_FROM='Precio Claro <no-reply@example.com>'
```

Configura el certificado TLS para el dominio:

```bash
kubectl -n precio-claro create secret tls precio-claro-tls \
  --cert=/ruta/al/fullchain.pem --key=/ruta/al/privkey.pem
```

Configura un `APP_ORIGIN` HTTPS idéntico al host del Ingress en `configmap.yaml`. Completa SMTP y PostgreSQL antes de desplegar.

## Aplicar

El Job de migración debe finalizar antes de iniciar la API. Aplica primero recursos compartidos y el Job:

```bash
kubectl apply -f precioclaro-api/deploy/k8s/namespace.yaml
kubectl -n precio-claro apply -f precioclaro-api/deploy/k8s/configmap.yaml
kubectl -n precio-claro apply -f precioclaro-api/deploy/k8s/migration-job.yaml
kubectl -n precio-claro wait --for=condition=complete job/precio-claro-migrate --timeout=5m
kubectl -n precio-claro apply -f precioclaro-api/deploy/k8s/api-service.yaml
kubectl -n precio-claro apply -f precioclaro-api/deploy/k8s/web-service.yaml
kubectl -n precio-claro apply -f precioclaro-api/deploy/k8s/api-deployment.yaml
kubectl -n precio-claro apply -f precioclaro-api/deploy/k8s/web-deployment.yaml
kubectl -n precio-claro apply -f precioclaro-api/deploy/k8s/ingress.yaml
kubectl -n precio-claro rollout status deployment/precio-claro-api
kubectl -n precio-claro rollout status deployment/precio-claro-web
kubectl -n precio-claro get pods,services,ingress
```

Para clusters que no comparten las imágenes Docker locales, publica las imágenes en un registry antes de aplicar. `kustomization.yaml` sirve como inventario completo, pero para la primera instalación usa el orden de arriba para evitar que la API arranque antes de terminar migraciones.

## Verificación

- `https://TU_HOST/api/health` devuelve `status: ok` y `database: postgresql`.
- `https://TU_HOST/api/docs` muestra Swagger/OpenAPI.
- La web carga bajo el mismo origen HTTPS que `/api` para conservar la cookie de sesión.
- Los logs no muestran claves, `DATABASE_URL`, tokens CAPTCHA ni contraseñas.

Los manifiestos preparan el despliegue; no implican que exista un cluster, dominio, registry o servicio PostgreSQL ya provisionado.