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
            settingsMenuItem = new ToolStripMenuItem();
            podAssignmentMenuItem = new ToolStripMenuItem();
            virtualPodMenuItem = new ToolStripMenuItem();
            debugMenuItem = new ToolStripMenuItem();
            aimDebugMenuItem = new ToolStripMenuItem();
            buttonDebugMenuItem = new ToolStripMenuItem();
            emulatorMenuItem = new ToolStripMenuItem();
            sessionPanel = new FlowLayoutPanel();
            sessionIdLabel = new Label();
            sessionIdInput = new NumericUpDown();
            startButton = new Button();
            rumbleButton = new Button();
            mantleUrlLabel = new Label();
            mantleUrlInput = new TextBox();
            applyMantleUrlButton = new Button();
            menuStrip.SuspendLayout();
            sessionPanel.SuspendLayout();
            ((System.ComponentModel.ISupportInitialize)sessionIdInput).BeginInit();
            SuspendLayout();
            //
            // logTextBox
            //
            logTextBox.Dock = DockStyle.Fill;
            logTextBox.Font = new Font("Consolas", 9F);
            logTextBox.Location = new Point(0, 59);
            logTextBox.Multiline = true;
            logTextBox.Name = "logTextBox";
            logTextBox.ReadOnly = true;
            logTextBox.ScrollBars = ScrollBars.Both;
            logTextBox.Size = new Size(800, 391);
            logTextBox.TabIndex = 0;
            logTextBox.WordWrap = false;
            //
            // menuStrip
            //
            menuStrip.Items.AddRange(new ToolStripItem[] { settingsMenuItem, debugMenuItem });
            menuStrip.Location = new Point(0, 0);
            menuStrip.Name = "menuStrip";
            menuStrip.Size = new Size(800, 24);
            menuStrip.TabIndex = 1;
            //
            // settingsMenuItem
            //
            settingsMenuItem.DropDownItems.AddRange(new ToolStripItem[] { podAssignmentMenuItem, virtualPodMenuItem });
            settingsMenuItem.Name = "settingsMenuItem";
            settingsMenuItem.Text = "設定(&S)";
            //
            // podAssignmentMenuItem
            //
            podAssignmentMenuItem.Name = "podAssignmentMenuItem";
            podAssignmentMenuItem.Text = "Podの割り当て(&P)";
            podAssignmentMenuItem.Click += podAssignmentMenuItem_Click;
            //
            // virtualPodMenuItem
            //
            virtualPodMenuItem.Name = "virtualPodMenuItem";
            virtualPodMenuItem.Text = "仮想デバイス(&V)";
            virtualPodMenuItem.Click += virtualPodMenuItem_Click;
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
            // sessionPanel
            //
            sessionPanel.AutoSize = true;
            sessionPanel.Controls.Add(sessionIdLabel);
            sessionPanel.Controls.Add(sessionIdInput);
            sessionPanel.Controls.Add(startButton);
            sessionPanel.Controls.Add(rumbleButton);
            sessionPanel.Controls.Add(mantleUrlLabel);
            sessionPanel.Controls.Add(mantleUrlInput);
            sessionPanel.Controls.Add(applyMantleUrlButton);
            sessionPanel.Dock = DockStyle.Top;
            sessionPanel.Location = new Point(0, 24);
            sessionPanel.Name = "sessionPanel";
            sessionPanel.Padding = new Padding(4);
            sessionPanel.Size = new Size(800, 35);
            sessionPanel.TabIndex = 2;
            sessionPanel.WrapContents = false;
            //
            // sessionIdLabel
            //
            sessionIdLabel.AutoSize = true;
            sessionIdLabel.Margin = new Padding(3, 7, 3, 3);
            sessionIdLabel.Name = "sessionIdLabel";
            sessionIdLabel.Text = "セッションID";
            //
            // sessionIdInput
            //
            sessionIdInput.Maximum = new decimal(new int[] { 1000000000, 0, 0, 0 });
            sessionIdInput.Name = "sessionIdInput";
            sessionIdInput.Size = new Size(100, 23);
            sessionIdInput.TabIndex = 0;
            //
            // startButton
            //
            startButton.AutoSize = true;
            startButton.Name = "startButton";
            startButton.TabIndex = 1;
            startButton.Text = "セッション開始(&S)";
            startButton.Click += startButton_Click;
            //
            // rumbleButton
            //
            rumbleButton.AutoSize = true;
            rumbleButton.Name = "rumbleButton";
            rumbleButton.TabIndex = 2;
            rumbleButton.Text = "Pod一括振動(&R)";
            rumbleButton.Click += rumbleButton_Click;
            //
            // mantleUrlLabel
            //
            mantleUrlLabel.AutoSize = true;
            mantleUrlLabel.Margin = new Padding(24, 7, 3, 3);
            mantleUrlLabel.Name = "mantleUrlLabel";
            mantleUrlLabel.Text = "mantle URL";
            //
            // mantleUrlInput
            //
            mantleUrlInput.Name = "mantleUrlInput";
            mantleUrlInput.Size = new Size(240, 23);
            mantleUrlInput.TabIndex = 3;
            mantleUrlInput.KeyDown += mantleUrlInput_KeyDown;
            //
            // applyMantleUrlButton
            //
            applyMantleUrlButton.AutoSize = true;
            applyMantleUrlButton.Name = "applyMantleUrlButton";
            applyMantleUrlButton.TabIndex = 4;
            applyMantleUrlButton.Text = "適用";
            applyMantleUrlButton.Click += applyMantleUrlButton_Click;
            //
            // Form1
            //
            AutoScaleDimensions = new SizeF(7F, 15F);
            AutoScaleMode = AutoScaleMode.Font;
            ClientSize = new Size(800, 450);
            Controls.Add(logTextBox);
            Controls.Add(sessionPanel);
            Controls.Add(menuStrip);
            MainMenuStrip = menuStrip;
            Name = "Form1";
            Text = "shuttle";
            menuStrip.ResumeLayout(false);
            menuStrip.PerformLayout();
            ((System.ComponentModel.ISupportInitialize)sessionIdInput).EndInit();
            sessionPanel.ResumeLayout(false);
            sessionPanel.PerformLayout();
            ResumeLayout(false);
            PerformLayout();
        }

        #endregion

        private TextBox logTextBox;
        private MenuStrip menuStrip;
        private ToolStripMenuItem settingsMenuItem;
        private ToolStripMenuItem podAssignmentMenuItem;
        private ToolStripMenuItem virtualPodMenuItem;
        private ToolStripMenuItem debugMenuItem;
        private ToolStripMenuItem aimDebugMenuItem;
        private ToolStripMenuItem buttonDebugMenuItem;
        private ToolStripMenuItem emulatorMenuItem;
        private FlowLayoutPanel sessionPanel;
        private Label sessionIdLabel;
        private NumericUpDown sessionIdInput;
        private Button startButton;
        private Button rumbleButton;
        private Label mantleUrlLabel;
        private TextBox mantleUrlInput;
        private Button applyMantleUrlButton;
    }
}
