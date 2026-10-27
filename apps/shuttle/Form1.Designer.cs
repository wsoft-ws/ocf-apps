namespace shuttle
{
    partial class Form1
    {
        /// <summary>
        ///  Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        /// <summary>
        ///  Clean up any resources being used.
        /// </summary>
        /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
        protected override void Dispose(bool disposing)
        {
            if (disposing && (components != null))
            {
                components.Dispose();
            }
            base.Dispose(disposing);
        }

        #region Windows Form Designer generated code

        /// <summary>
        ///  Required method for Designer support - do not modify
        ///  the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
            logTextBox = new TextBox();
            menuStrip = new MenuStrip();
            debugMenuItem = new ToolStripMenuItem();
            aimDebugMenuItem = new ToolStripMenuItem();
            buttonDebugMenuItem = new ToolStripMenuItem();
            emulatorMenuItem = new ToolStripMenuItem();
            menuStrip.SuspendLayout();
            SuspendLayout();
            //
            // logTextBox
            //
            logTextBox.Dock = DockStyle.Fill;
            logTextBox.Font = new Font("Consolas", 9F);
            logTextBox.Location = new Point(0, 24);
            logTextBox.Multiline = true;
            logTextBox.Name = "logTextBox";
            logTextBox.ReadOnly = true;
            logTextBox.ScrollBars = ScrollBars.Both;
            logTextBox.Size = new Size(800, 426);
            logTextBox.TabIndex = 0;
            logTextBox.WordWrap = false;
            //
            // menuStrip
            //
            menuStrip.Items.AddRange(new ToolStripItem[] { debugMenuItem });
            menuStrip.Location = new Point(0, 0);
            menuStrip.Name = "menuStrip";
            menuStrip.Size = new Size(800, 24);
            menuStrip.TabIndex = 1;
            //
            // debugMenuItem
            //
            debugMenuItem.DropDownItems.AddRange(new ToolStripItem[] { aimDebugMenuItem, buttonDebugMenuItem, emulatorMenuItem });
            debugMenuItem.Name = "debugMenuItem";
            debugMenuItem.Text = "デバッグ(&D)";
            //
            // aimDebugMenuItem
            //
            aimDebugMenuItem.Name = "aimDebugMenuItem";
            aimDebugMenuItem.Text = "照準(&A)";
            aimDebugMenuItem.Click += aimDebugMenuItem_Click;
            //
            // buttonDebugMenuItem
            //
            buttonDebugMenuItem.Name = "buttonDebugMenuItem";
            buttonDebugMenuItem.Text = "ボタン(&B)";
            buttonDebugMenuItem.Click += buttonDebugMenuItem_Click;
            //
            // emulatorMenuItem
            //
            emulatorMenuItem.Name = "emulatorMenuItem";
            emulatorMenuItem.Text = "エミュレーター(&E)";
            emulatorMenuItem.Click += emulatorMenuItem_Click;
            //
            // Form1
            //
            AutoScaleDimensions = new SizeF(7F, 15F);
            AutoScaleMode = AutoScaleMode.Font;
            ClientSize = new Size(800, 450);
            Controls.Add(logTextBox);
            Controls.Add(menuStrip);
            MainMenuStrip = menuStrip;
            Name = "Form1";
            Text = "shuttle";
            menuStrip.ResumeLayout(false);
            menuStrip.PerformLayout();
            ResumeLayout(false);
            PerformLayout();
        }

        #endregion

        private TextBox logTextBox;
        private MenuStrip menuStrip;
        private ToolStripMenuItem debugMenuItem;
        private ToolStripMenuItem aimDebugMenuItem;
        private ToolStripMenuItem buttonDebugMenuItem;
        private ToolStripMenuItem emulatorMenuItem;
    }
}
