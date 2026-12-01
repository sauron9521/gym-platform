FROM ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
# Package patch versions come from Ubuntu's supported repositories, not a frozen apt snapshot.
RUN printf '#!/bin/sh\nexit 101\n' > /usr/sbin/policy-rc.d \
    && chmod 755 /usr/sbin/policy-rc.d \
    && sed -i 's|^URIs: http://archive\.ubuntu\.com/ubuntu/$|URIs: http://azure.archive.ubuntu.com/ubuntu/|;s|^URIs: http://security\.ubuntu\.com/ubuntu/$|URIs: http://azure.archive.ubuntu.com/ubuntu/|' /etc/apt/sources.list.d/ubuntu.sources \
    && test "$(grep -c '^URIs: http://azure.archive.ubuntu.com/ubuntu/$' /etc/apt/sources.list.d/ubuntu.sources)" = 2 \
    && apt-get -o Acquire::Retries=5 -o Acquire::http::Timeout=15 -o Acquire::https::Timeout=15 -o APT::Update::Error-Mode=any update \
    && DEBIAN_FRONTEND=noninteractive apt-get -o Acquire::Retries=5 -o Acquire::http::Timeout=15 -o Acquire::https::Timeout=15 install -y --no-install-recommends openssh-server \
    && rm -rf /var/lib/apt/lists/* /etc/ssh/ssh_host_*
