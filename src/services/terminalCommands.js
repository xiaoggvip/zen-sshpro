// 终端命令服务
// 提供常用终端命令的定义，包括通用命令和不同终端的特定命令

/**
 * 获取通用终端命令
 * @returns {Array} 通用终端命令数组
 */
export function getCommonCommands() {
  return [
    {
      id: 'common-1',
      name: '查看当前目录',
      command: 'pwd',
      type: 'command'
    },
    {
      id: 'common-2',
      name: '列出目录内容',
      command: 'ls -la',
      type: 'command'
    },
    {
      id: 'common-3',
      name: '切换目录',
      command: 'cd ',
      type: 'command'
    },
    {
      id: 'common-4',
      name: '创建目录',
      command: 'mkdir ',
      type: 'command'
    },
    {
      id: 'common-5',
      name: '删除文件',
      command: 'rm ',
      type: 'command'
    },
    {
      id: 'common-6',
      name: '删除目录',
      command: 'rm -rf ',
      type: 'command'
    },
    {
      id: 'common-7',
      name: '复制文件',
      command: 'cp ',
      type: 'command'
    },
    {
      id: 'common-8',
      name: '移动文件',
      command: 'mv ',
      type: 'command'
    },
    {
      id: 'common-9',
      name: '查看文件内容',
      command: 'cat ',
      type: 'command'
    },
    {
      id: 'common-10',
      name: '编辑文件',
      command: 'vi ',
      type: 'command'
    },
    {
      id: 'common-11',
      name: '查看系统信息',
      command: 'uname -a',
      type: 'command'
    },
    {
      id: 'common-12',
      name: '查看内存使用',
      command: 'free -h',
      type: 'command'
    },
    {
      id: 'common-13',
      name: '查看磁盘使用',
      command: 'df -h',
      type: 'command'
    },
    {
      id: 'common-13-2',
      name: '查看目录和文件大小',
      command: 'du -h --max-depth=1',
      type: 'command'
    },
    {
      id: 'common-14',
      name: '查看进程',
      command: 'ps aux',
      type: 'command'
    },
    {
      id: 'common-15',
      name: '杀死进程',
      command: 'kill ',
      type: 'command'
    },
    {
      id: 'common-16',
      name: '重启系统',
      command: 'reboot',
      type: 'command'
    },
    {
      id: 'common-17',
      name: '关闭系统',
      command: 'shutdown -h now',
      type: 'command'
    },
    {
      id: 'common-18',
      name: '更新系统',
      command: 'apt update && apt upgrade -y',
      type: 'command'
    },
    {
      id: 'common-19',
      name: '安装软件',
      command: 'apt install ',
      type: 'command'
    },
    {
      id: 'common-20',
      name: '查看IP地址',
      command: 'ip addr',
      type: 'command'
    },
    // Git相关命令
    {
      id: 'common-21',
      name: 'Git查看状态',
      command: 'git status',
      type: 'command'
    },
    {
      id: 'common-22',
      name: 'Git添加文件',
      command: 'git add ',
      type: 'command'
    },
    {
      id: 'common-23',
      name: 'Git提交',
      command: 'git commit -m ""',
      type: 'command'
    },
    {
      id: 'common-24',
      name: 'Git推送',
      command: 'git push',
      type: 'command'
    },
    {
      id: 'common-25',
      name: 'Git拉取',
      command: 'git pull',
      type: 'command'
    },
    {
      id: 'common-26',
      name: 'Git查看分支',
      command: 'git branch',
      type: 'command'
    },
    {
      id: 'common-27',
      name: 'Git切换分支',
      command: 'git checkout ',
      type: 'command'
    },
    {
      id: 'common-28',
      name: 'Git合并分支',
      command: 'git merge ',
      type: 'command'
    },
    {
      id: 'common-29',
      name: 'Git查看日志',
      command: 'git log',
      type: 'command'
    },
    {
      id: 'common-30',
      name: 'Git克隆仓库',
      command: 'git clone ',
      type: 'command'
    },
    // SVN相关命令
    {
      id: 'common-31',
      name: 'SVN查看状态',
      command: 'svn status',
      type: 'command'
    },
    {
      id: 'common-32',
      name: 'SVN添加文件',
      command: 'svn add ',
      type: 'command'
    },
    {
      id: 'common-33',
      name: 'SVN提交',
      command: 'svn commit -m ""',
      type: 'command'
    },
    {
      id: 'common-34',
      name: 'SVN更新',
      command: 'svn update',
      type: 'command'
    },
    {
      id: 'common-35',
      name: 'SVN检出',
      command: 'svn checkout ',
      type: 'command'
    },
    {
      id: 'common-36',
      name: 'SVN查看日志',
      command: 'svn log',
      type: 'command'
    },
    // NPM相关命令
    {
      id: 'common-37',
      name: 'NPM安装依赖',
      command: 'npm install',
      type: 'command'
    },
    {
      id: 'common-38',
      name: 'NPM运行脚本',
      command: 'npm run ',
      type: 'command'
    },
    {
      id: 'common-39',
      name: 'NPM启动项目',
      command: 'npm start',
      type: 'command'
    },
    {
      id: 'common-40',
      name: 'NPM运行测试',
      command: 'npm test',
      type: 'command'
    },
    {
      id: 'common-41',
      name: 'NPM构建项目',
      command: 'npm run build',
      type: 'command'
    },
    {
      id: 'common-42',
      name: 'NPM发布包',
      command: 'npm publish',
      type: 'command'
    },
    {
      id: 'common-43',
      name: 'NPM初始化项目',
      command: 'npm init',
      type: 'command'
    },
    {
      id: 'common-44',
      name: 'NPM卸载依赖',
      command: 'npm uninstall ',
      type: 'command'
    },
    // Composer相关命令
    {
      id: 'common-45',
      name: 'Composer安装依赖',
      command: 'composer install',
      type: 'command'
    },
    {
      id: 'common-46',
      name: 'Composer更新依赖',
      command: 'composer update',
      type: 'command'
    },
    {
      id: 'common-47',
      name: 'Composer添加依赖',
      command: 'composer require ',
      type: 'command'
    },
    {
      id: 'common-48',
      name: 'Composer移除依赖',
      command: 'composer remove ',
      type: 'command'
    },
    {
      id: 'common-49',
      name: 'Composer更新自身',
      command: 'composer self-update',
      type: 'command'
    },
    {
      id: 'common-50',
      name: 'Composer查看版本',
      command: 'composer --version',
      type: 'command'
    },
    {
      id: 'common-51',
      name: 'Composer查看已安装的包',
      command: 'composer show',
      type: 'command'
    },
    {
      id: 'common-52',
      name: 'Composer创建项目',
      command: 'composer create-project ',
      type: 'command'
    },
    {
      id: 'common-53',
      name: 'Composer dump-autoload',
      command: 'composer dump-autoload',
      type: 'command'
    },
    {
      id: 'common-54',
      name: 'Composer执行脚本',
      command: 'composer run-script ',
      type: 'command'
    }
  ];
}

/**
 * 获取Windows终端命令
 * @returns {Array} Windows终端命令数组
 */
export function getWindowsCommands() {
  return [
    {
      id: 'windows-1',
      name: '查看当前目录',
      command: 'cd',
      type: 'command'
    },
    {
      id: 'windows-2',
      name: '列出目录内容',
      command: 'dir',
      type: 'command'
    },
    {
      id: 'windows-3',
      name: '切换目录',
      command: 'cd ',
      type: 'command'
    },
    {
      id: 'windows-4',
      name: '创建目录',
      command: 'mkdir ',
      type: 'command'
    },
    {
      id: 'windows-5',
      name: '删除文件',
      command: 'del ',
      type: 'command'
    },
    {
      id: 'windows-6',
      name: '删除目录',
      command: 'rmdir /s /q ',
      type: 'command'
    },
    {
      id: 'windows-7',
      name: '复制文件',
      command: 'copy ',
      type: 'command'
    },
    {
      id: 'windows-8',
      name: '移动文件',
      command: 'move ',
      type: 'command'
    },
    {
      id: 'windows-9',
      name: '查看文件内容',
      command: 'type ',
      type: 'command'
    },
    {
      id: 'windows-10',
      name: '编辑文件',
      command: 'notepad ',
      type: 'command'
    },
    {
      id: 'windows-11',
      name: '查看系统信息',
      command: 'systeminfo',
      type: 'command'
    },
    {
      id: 'windows-12',
      name: '查看内存使用',
      command: 'tasklist',
      type: 'command'
    },
    {
      id: 'windows-13',
      name: '查看磁盘使用',
      command: 'wmic logicaldisk get size,freespace,caption',
      type: 'command'
    },
    {
      id: 'windows-14',
      name: '查看进程',
      command: 'tasklist',
      type: 'command'
    },
    {
      id: 'windows-15',
      name: '杀死进程',
      command: 'taskkill /F /PID ',
      type: 'command'
    },
    {
      id: 'windows-16',
      name: '重启系统',
      command: 'shutdown /r /t 0',
      type: 'command'
    },
    {
      id: 'windows-17',
      name: '关闭系统',
      command: 'shutdown /s /t 0',
      type: 'command'
    },
    {
      id: 'windows-18',
      name: '查看IP地址',
      command: 'ipconfig',
      type: 'command'
    },
    {
      id: 'windows-19',
      name: 'ping测试',
      command: 'ping ',
      type: 'command'
    },
    {
      id: 'windows-20',
      name: '查看环境变量',
      command: 'set',
      type: 'command'
    }
  ];
}

/**
 * 获取macOS终端命令
 * @returns {Array} macOS终端命令数组
 */
export function getMacOSCommands() {
  return [
    {
      id: 'macos-1',
      name: '查看当前目录',
      command: 'pwd',
      type: 'command'
    },
    {
      id: 'macos-2',
      name: '列出目录内容',
      command: 'ls -la',
      type: 'command'
    },
    {
      id: 'macos-3',
      name: '切换目录',
      command: 'cd ',
      type: 'command'
    },
    {
      id: 'macos-4',
      name: '创建目录',
      command: 'mkdir ',
      type: 'command'
    },
    {
      id: 'macos-5',
      name: '删除文件',
      command: 'rm ',
      type: 'command'
    },
    {
      id: 'macos-6',
      name: '删除目录',
      command: 'rm -rf ',
      type: 'command'
    },
    {
      id: 'macos-7',
      name: '复制文件',
      command: 'cp ',
      type: 'command'
    },
    {
      id: 'macos-8',
      name: '移动文件',
      command: 'mv ',
      type: 'command'
    },
    {
      id: 'macos-9',
      name: '查看文件内容',
      command: 'cat ',
      type: 'command'
    },
    {
      id: 'macos-10',
      name: '编辑文件',
      command: 'nano ',
      type: 'command'
    },
    {
      id: 'macos-11',
      name: '查看系统信息',
      command: 'system_profiler',
      type: 'command'
    },
    {
      id: 'macos-12',
      name: '查看内存使用',
      command: 'top',
      type: 'command'
    },
    {
      id: 'macos-13',
      name: '查看磁盘使用',
      command: 'df -h',
      type: 'command'
    },
    {
      id: 'macos-14',
      name: '查看进程',
      command: 'ps aux',
      type: 'command'
    },
    {
      id: 'macos-15',
      name: '杀死进程',
      command: 'kill ',
      type: 'command'
    },
    {
      id: 'macos-16',
      name: '重启系统',
      command: 'sudo reboot',
      type: 'command'
    },
    {
      id: 'macos-17',
      name: '关闭系统',
      command: 'sudo shutdown -h now',
      type: 'command'
    },
    {
      id: 'macos-18',
      name: '更新系统',
      command: 'softwareupdate -ia',
      type: 'command'
    },
    {
      id: 'macos-19',
      name: '安装软件',
      command: 'brew install ',
      type: 'command'
    },
    {
      id: 'macos-20',
      name: '查看IP地址',
      command: 'ifconfig',
      type: 'command'
    }
  ];
}

/**
 * 获取所有终端命令，按类别组织
 * @returns {Array} 组织好的终端命令树结构
 */
export function getAllCommands() {
  return [
    {
      id: 'common',
      name: '通用命令',
      type: 'directory',
      children: getCommonCommands()
    },
    {
      id: 'windows',
      name: 'Windows命令',
      type: 'directory',
      children: getWindowsCommands()
    },
    {
      id: 'macos',
      name: 'macOS命令',
      type: 'directory',
      children: getMacOSCommands()
    }
  ];
}
